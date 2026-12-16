import Link from "next/link";
import { requireSession } from "@/lib/access";
import { createInvoice, markInvoicePaid } from "./financeiro-actions";
import { createLedgerEntry } from "./gestao-actions";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const invoiceStatusLabels: Record<string, string> = {
  open: "Em aberto",
  overdue: "Vencida",
  paid: "Paga",
  cancelled: "Cancelada",
};

export async function Financeiro({
  tenant,
  canEdit,
  result,
}: {
  tenant: string;
  canEdit: boolean;
  result?: string;
}) {
  const { supabase } = await requireSession();
  const [ledgerRes, invoicesRes, contactsRes] = await Promise.all([
    supabase
      .from("ledger_entries")
      .select("id,entry_type,category,description,amount_cents,due_date,paid,voided")
      .eq("tenant_id", tenant)
      .eq("voided", false)
      .order("due_date", { ascending: false })
      .limit(50),
    supabase
      .from("invoices")
      .select(
        "id,reference_code,description,amount_cents,due_date,status,payment_link,barcode,contact:contacts(display_name,phone)",
      )
      .eq("tenant_id", tenant)
      .order("due_date", { ascending: false })
      .limit(50),
    supabase
      .from("contacts")
      .select("id,display_name,phone")
      .eq("tenant_id", tenant)
      .order("display_name")
      .limit(100),
  ]);

  if (ledgerRes.error || invoicesRes.error || contactsRes.error) {
    throw new Error("Falha ao consultar dados financeiros.");
  }

  const ledger = ledgerRes.data ?? [];
  const invoices = invoicesRes.data ?? [];
  const contacts = contactsRes.data ?? [];

  let paidIncome = 0;
  let paidExpense = 0;
  let receivable = 0;
  let payable = 0;
  for (const row of ledger) {
    if (row.paid) {
      if (row.entry_type === "income") paidIncome += row.amount_cents;
      else paidExpense += row.amount_cents;
    } else {
      if (row.entry_type === "income") receivable += row.amount_cents;
      else payable += row.amount_cents;
    }
  }
  const balance = paidIncome - paidExpense;
  const forecast = balance + receivable - payable;

  return (
    <div className="grid max-w-4xl gap-5">
      {result === "fatura" && (
        <p role="status">
          Fatura cadastrada! O cliente já pode pedir a 2ª via no WhatsApp e receber por programação
          (custo R$ 0 de IA).
        </p>
      )}
      {result === "paga" && <p role="status">Fatura marcada como paga.</p>}
      {result === "financeiro" && <p role="status">Lançamento financeiro registrado.</p>}
      {result === "invalido" && <p role="alert">Confira os dados preenchidos antes de salvar.</p>}
      {result === "erro" && <p role="alert">Não foi possível salvar o registro financeiro.</p>}

      <section className="panel grid gap-4 p-5" aria-labelledby="resumo-financeiro">
        <h2 id="resumo-financeiro" className="text-lg font-semibold">
          Resumo de Caixa
        </h2>
        <div className="grid gap-3 text-sm sm:grid-cols-2">
          <p>
            Saldo realizado: <strong>{brl.format(balance / 100)}</strong>
          </p>
          <p>
            Saldo previsto: <strong>{brl.format(forecast / 100)}</strong>
          </p>
          <p className="muted">A receber: {brl.format(receivable / 100)}</p>
          <p className="muted">A pagar: {brl.format(payable / 100)}</p>
        </div>
      </section>

      <section className="panel grid gap-4 p-5" aria-labelledby="faturas-clientes">
        <div>
          <h2 id="faturas-clientes" className="text-lg font-semibold">
            Faturas de Clientes ({invoices.length})
          </h2>
          <p className="muted text-sm">
            Quando o cliente solicitar fatura/2ª via pelo WhatsApp, o sistema consulta esta tabela
            diretamente em código — sem gastar créditos de IA.
          </p>
        </div>

        {canEdit &&
          (contacts.length > 0 ? (
            <details className="border-t pt-3">
              <summary className="cursor-pointer font-medium">
                Emitir / registrar nova fatura
              </summary>
              <form action={createInvoice.bind(null, tenant)} className="mt-3 grid gap-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1">
                    Cliente
                    <select name="contact_id" required>
                      {contacts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.display_name} {c.phone ? `(${c.phone})` : ""}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1">
                    Código da fatura
                    <input
                      name="reference_code"
                      required
                      maxLength={60}
                      placeholder="Ex.: FAT-2026-001"
                    />
                  </label>
                </div>
                <label className="grid gap-1">
                  Descrição
                  <input
                    name="description"
                    required
                    maxLength={200}
                    placeholder="Ex.: Honorários Dezembro/2026"
                  />
                </label>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1">
                    Valor (R$)
                    <input name="amount" required inputMode="decimal" placeholder="350,00" />
                  </label>
                  <label className="grid gap-1">
                    Vencimento
                    <input name="due_date" type="date" required />
                  </label>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1">
                    Link de pagamento (opcional)
                    <input name="payment_link" maxLength={500} placeholder="https://..." />
                  </label>
                  <label className="grid gap-1">
                    Linha digitável / Pix copia e cola (opcional)
                    <input name="barcode" maxLength={160} />
                  </label>
                </div>
                <button type="submit" className="justify-self-start">
                  Registrar fatura
                </button>
              </form>
            </details>
          ) : (
            <p className="muted border-t pt-3 text-sm">
              Cadastre ao menos um cliente em{" "}
              <Link href={`/empresa/${tenant}/clientes?aba=base`} className="underline">
                Clientes
              </Link>{" "}
              para vincular faturas.
            </p>
          ))}

        {invoices.length > 0 && (
          <ul className="grid gap-2 border-t pt-3 text-sm">
            {invoices.map((inv) => {
              const client = inv.contact as unknown as {
                display_name: string;
                phone: string | null;
              } | null;
              return (
                <li
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-b pb-2"
                >
                  <div>
                    <p className="font-semibold">
                      {inv.reference_code} — {inv.description}
                    </p>
                    <p className="muted text-xs">
                      {client?.display_name ?? "Cliente"} · {brl.format(inv.amount_cents / 100)} ·
                      Venc. {inv.due_date} · {invoiceStatusLabels[inv.status] ?? inv.status}
                    </p>
                  </div>
                  {canEdit && (inv.status === "open" || inv.status === "overdue") && (
                    <form action={markInvoicePaid.bind(null, tenant, inv.id)}>
                      <button type="submit">Marcar como paga</button>
                    </form>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="panel grid gap-4 p-5" aria-labelledby="lancamentos-caixa">
        <h2 id="lancamentos-caixa" className="text-lg font-semibold">
          Lançamentos de Caixa ({ledger.length})
        </h2>
        {canEdit && (
          <details className="border-t pt-3">
            <summary className="cursor-pointer font-medium">Novo lançamento financeiro</summary>
            <form action={createLedgerEntry.bind(null, tenant)} className="mt-3 grid gap-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1">
                  Tipo
                  <select name="entry_type" defaultValue="income">
                    <option value="income">Receita</option>
                    <option value="expense">Despesa</option>
                  </select>
                </label>
                <label className="grid gap-1">
                  Categoria
                  <input name="category" maxLength={60} defaultValue="Geral" />
                </label>
              </div>
              <label className="grid gap-1">
                Descrição
                <input name="description" required maxLength={200} />
              </label>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1">
                  Valor (R$)
                  <input name="amount" required inputMode="decimal" placeholder="150,00" />
                </label>
                <label className="grid gap-1">
                  Vencimento
                  <input name="due_date" type="date" required />
                </label>
              </div>
              <label className="flex items-center gap-2 text-sm">
                <input name="paid" type="checkbox" />
                Já pago / recebido
              </label>
              <button type="submit" className="justify-self-start">
                Registrar lançamento
              </button>
            </form>
          </details>
        )}
        {ledger.length > 0 && (
          <ul className="grid gap-2 border-t pt-3 text-sm">
            {ledger.slice(0, 15).map((row) => (
              <li key={row.id} className="flex flex-wrap justify-between gap-2">
                <span>
                  {row.entry_type === "income" ? "+" : "-"} {row.description} ({row.category})
                </span>
                <span className="muted">
                  {brl.format(row.amount_cents / 100)} · {row.due_date} ·{" "}
                  {row.paid ? "Liquidado" : "Pendente"}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

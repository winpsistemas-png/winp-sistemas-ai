import { requireSession } from "@/lib/access";
import {
  isModuleEnabled,
  isModuleStatus,
  isPlatformModuleKey,
  platformModules,
  type PlatformModuleKey,
} from "@/lib/modules";
import { BrainAssistant } from "./brain-assistant";
import {
  createContentDraft,
  createLedgerEntry,
  createProduct,
  decideAction,
} from "./gestao-actions";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const actionLabels: Record<string, string> = {
  product: "Cadastro de produto/estoque",
  ledger: "Lançamento financeiro",
  content: "Rascunho de conteúdo",
};

export async function Gestao({
  tenant,
  canEdit,
  result,
}: {
  tenant: string;
  canEdit: boolean;
  result?: string;
}) {
  const { supabase } = await requireSession();
  const { data: moduleRows, error: moduleError } = await supabase
    .from("tenant_modules")
    .select("module_key,status")
    .eq("tenant_id", tenant);
  if (moduleError) throw new Error("Falha ao consultar módulos da sala.");

  const enabled = new Set<PlatformModuleKey>();
  for (const row of moduleRows ?? []) {
    if (
      isPlatformModuleKey(row.module_key) &&
      isModuleStatus(row.status) &&
      isModuleEnabled(row.status)
    ) {
      enabled.add(row.module_key);
    }
  }

  const hasFinance = enabled.has("financeiro");
  const hasStock = enabled.has("estoque");
  const hasContent = enabled.has("redes_sociais");

  const [ledgerRes, productsRes, draftsRes, actionsRes] = await Promise.all([
    hasFinance
      ? supabase
          .from("ledger_entries")
          .select("id,entry_type,category,description,amount_cents,due_date,paid,voided")
          .eq("tenant_id", tenant)
          .eq("voided", false)
          .order("due_date", { ascending: false })
          .limit(50)
      : Promise.resolve({ data: [], error: null }),
    hasStock
      ? supabase
          .from("products")
          .select("id,name,sku,price_cents,stock,min_stock")
          .eq("tenant_id", tenant)
          .eq("archived", false)
          .order("created_at", { ascending: false })
          .limit(50)
      : Promise.resolve({ data: [], error: null }),
    hasContent
      ? supabase
          .from("content_drafts")
          .select("id,channel,title,status,updated_at")
          .eq("tenant_id", tenant)
          .order("updated_at", { ascending: false })
          .limit(30)
      : Promise.resolve({ data: [], error: null }),
    supabase
      .from("business_actions")
      .select("id,action_kind,summary,payload,created_at")
      .eq("tenant_id", tenant)
      .eq("status", "pending")
      .order("created_at", { ascending: false })
      .limit(20),
  ]);

  if (ledgerRes.error || productsRes.error || draftsRes.error || actionsRes.error) {
    throw new Error("Falha ao consultar dados da sala de gestão.");
  }

  const ledger = ledgerRes.data ?? [];
  const products = productsRes.data ?? [];
  const drafts = draftsRes.data ?? [];
  const pendingActions = actionsRes.data ?? [];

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
  const lowStock = products.filter((p) => p.stock <= p.min_stock).length;

  return (
    <div className="grid max-w-4xl gap-5">
      {result === "produto" && <p role="status">Produto cadastrado no estoque.</p>}
      {result === "financeiro" && <p role="status">Lançamento financeiro registrado.</p>}
      {result === "conteudo" && <p role="status">Rascunho de conteúdo salvo.</p>}
      {result === "confirmada" && (
        <p role="status">Proposta da IA confirmada e aplicada na base da empresa.</p>
      )}
      {result === "rejeitada" && <p role="status">Proposta da IA rejeitada.</p>}
      {result === "invalido" && <p role="alert">Confira os campos informados antes de salvar.</p>}
      {result === "erro" && (
        <p role="alert">Não foi possível concluir a operação. Verifique os módulos ativos.</p>
      )}

      <section className="panel grid gap-2 p-5">
        <h2 className="text-lg font-semibold">Módulos ativos nesta sala</h2>
        <p className="muted text-sm">
          {enabled.size
            ? Array.from(enabled)
                .map((key) => platformModules[key].name)
                .join(" · ")
            : "Nenhum módulo de gestão ativado nesta sala ainda."}
        </p>
      </section>

      {canEdit && <BrainAssistant tenant={tenant} />}

      {pendingActions.length > 0 && (
        <section className="panel grid gap-3 p-5" aria-labelledby="propostas-ia">
          <h2 id="propostas-ia" className="text-lg font-semibold">
            Propostas pendentes da IA ({pendingActions.length})
          </h2>
          <p className="muted text-sm">
            Nenhuma alteração sugerida pela IA é aplicada sem sua confirmação explícita.
          </p>
          <ul className="grid gap-3">
            {pendingActions.map((act) => (
              <li key={act.id} className="grid gap-2 border-t pt-3 text-sm">
                <p className="font-semibold">
                  {actionLabels[act.action_kind] ?? act.action_kind}: {act.summary}
                </p>
                <pre className="muted overflow-x-auto text-xs">
                  {JSON.stringify(act.payload, null, 2)}
                </pre>
                {canEdit && (
                  <div className="flex flex-wrap gap-2">
                    <form action={decideAction.bind(null, tenant, act.id, "confirm")}>
                      <button type="submit">Confirmar e aplicar</button>
                    </form>
                    <form action={decideAction.bind(null, tenant, act.id, "reject")}>
                      <button type="submit">Rejeitar</button>
                    </form>
                  </div>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}

      {hasFinance && (
        <section className="panel grid gap-4 p-5" aria-labelledby="modulo-financeiro">
          <h2 id="modulo-financeiro" className="text-lg font-semibold">
            Financeiro
          </h2>
          <div className="grid gap-2 text-sm sm:grid-cols-2">
            <p>
              Saldo realizado: <strong>{brl.format(balance / 100)}</strong>
            </p>
            <p>
              Saldo previsto: <strong>{brl.format(forecast / 100)}</strong>
            </p>
            <p className="muted">A receber: {brl.format(receivable / 100)}</p>
            <p className="muted">A pagar: {brl.format(payable / 100)}</p>
          </div>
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
              {ledger.slice(0, 10).map((row) => (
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
      )}

      {hasStock && (
        <section className="panel grid gap-4 p-5" aria-labelledby="modulo-estoque">
          <h2 id="modulo-estoque" className="text-lg font-semibold">
            Produtos & Estoque ({products.length})
          </h2>
          {lowStock > 0 && (
            <p className="text-sm font-semibold">
              Atenção: {lowStock} produto(s) no estoque mínimo ou abaixo.
            </p>
          )}
          {canEdit && (
            <details className="border-t pt-3">
              <summary className="cursor-pointer font-medium">Cadastrar produto</summary>
              <form action={createProduct.bind(null, tenant)} className="mt-3 grid gap-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1">
                    Nome
                    <input name="name" required maxLength={120} />
                  </label>
                  <label className="grid gap-1">
                    SKU
                    <input name="sku" required maxLength={50} />
                  </label>
                </div>
                <div className="grid gap-3 sm:grid-cols-3">
                  <label className="grid gap-1">
                    Preço (R$)
                    <input name="price" required inputMode="decimal" placeholder="59,90" />
                  </label>
                  <label className="grid gap-1">
                    Estoque inicial
                    <input name="stock" type="number" min={0} max={1000000} defaultValue={0} />
                  </label>
                  <label className="grid gap-1">
                    Estoque mínimo
                    <input name="min_stock" type="number" min={0} max={1000000} defaultValue={0} />
                  </label>
                </div>
                <button type="submit" className="justify-self-start">
                  Salvar produto
                </button>
              </form>
            </details>
          )}
          {products.length > 0 && (
            <ul className="grid gap-2 border-t pt-3 text-sm">
              {products.slice(0, 10).map((item) => (
                <li key={item.id} className="flex flex-wrap justify-between gap-2">
                  <span>
                    {item.name} <code className="muted text-xs">({item.sku})</code>
                  </span>
                  <span className="muted">
                    {brl.format(item.price_cents / 100)} · Estoque: {item.stock} (mín.{" "}
                    {item.min_stock})
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {hasContent && (
        <section className="panel grid gap-4 p-5" aria-labelledby="modulo-conteudo">
          <h2 id="modulo-conteudo" className="text-lg font-semibold">
            Conteúdo & Redes ({drafts.length})
          </h2>
          {canEdit && (
            <details className="border-t pt-3">
              <summary className="cursor-pointer font-medium">Novo rascunho de conteúdo</summary>
              <form action={createContentDraft.bind(null, tenant)} className="mt-3 grid gap-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1">
                    Canal
                    <select name="channel" defaultValue="Instagram">
                      <option value="Instagram">Instagram</option>
                      <option value="Facebook">Facebook</option>
                      <option value="LinkedIn">LinkedIn</option>
                      <option value="TikTok">TikTok</option>
                      <option value="Site">Site</option>
                      <option value="Outro">Outro</option>
                    </select>
                  </label>
                  <label className="grid gap-1">
                    Status
                    <select name="status" defaultValue="draft">
                      <option value="draft">Rascunho</option>
                      <option value="planned">Planejado</option>
                    </select>
                  </label>
                </div>
                <label className="grid gap-1">
                  Título
                  <input name="title" required maxLength={160} />
                </label>
                <label className="grid gap-1">
                  Texto
                  <textarea name="body" rows={3} required maxLength={10000} />
                </label>
                <button type="submit" className="justify-self-start">
                  Salvar rascunho
                </button>
              </form>
            </details>
          )}
          {drafts.length > 0 && (
            <ul className="grid gap-2 border-t pt-3 text-sm">
              {drafts.slice(0, 10).map((draft) => (
                <li key={draft.id} className="flex flex-wrap justify-between gap-2">
                  <span>
                    <strong>{draft.channel}:</strong> {draft.title}
                  </span>
                  <span className="muted">
                    {draft.status === "planned" ? "Planejado" : "Rascunho"}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
    </div>
  );
}

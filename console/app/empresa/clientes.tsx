import Link from "next/link";
import { requireSession } from "@/lib/access";
import { Agents } from "./agents";
import { Central } from "./central";
import { createClientContact } from "./clientes-actions";
import { Knowledge } from "./knowledge";
import { Protocolo } from "./protocolo";

const subTabs = [
  { key: "base", label: "Base de Clientes (CRM)" },
  { key: "atendimento", label: "Atendimento ao Cliente (Winp 24h)" },
  { key: "protocolo", label: "Protocolo & Plantão 24h" },
  { key: "agentes", label: "Agentes IA" },
  { key: "conhecimento", label: "Base de Conhecimento" },
] as const;

type ClientesTab = (typeof subTabs)[number]["key"];

export async function Clientes({
  tenant,
  canEdit,
  search,
}: {
  tenant: string;
  canEdit: boolean;
  search: {
    aba?: string;
    resultado?: string;
    conversa?: string;
    status?: string;
    termo?: string;
    tipo?: string;
    pagina?: string;
  };
}) {
  const activeTab: ClientesTab = subTabs.some((t) => t.key === search.aba)
    ? (search.aba as ClientesTab)
    : "base";

  let tabContent: React.ReactNode;

  if (activeTab === "atendimento") {
    tabContent = <Central tenant={tenant} search={search} />;
  } else if (activeTab === "protocolo") {
    tabContent = <Protocolo tenant={tenant} canEdit={canEdit} result={search.resultado} />;
  } else if (activeTab === "agentes") {
    const { supabase } = await requireSession();
    const table = supabase.from("agents");
    const query = canEdit
      ? table.select("id,name,instructions,rules,tone,enabled")
      : table.select("id,name,enabled");
    const { data, error } = await query.eq("tenant_id", tenant).order("created_at").order("id");
    if (error) throw new Error("Falha ao consultar agentes.");
    const agents = (data ?? []).map((agent) => ({
      id: agent.id,
      name: agent.name,
      enabled: agent.enabled,
      instructions:
        "instructions" in agent && typeof agent.instructions === "string" ? agent.instructions : "",
      rules: "rules" in agent && typeof agent.rules === "string" ? agent.rules : "",
      tone: "tone" in agent && typeof agent.tone === "string" ? agent.tone : "",
    }));
    tabContent = (
      <Agents tenant={tenant} agents={agents} canEdit={canEdit} result={search.resultado} />
    );
  } else if (activeTab === "conhecimento") {
    tabContent = <Knowledge tenant={tenant} canEdit={canEdit} search={search} />;
  } else {
    const { supabase } = await requireSession();
    const { data: contacts, error } = await supabase
      .from("contacts")
      .select("id,display_name,phone,document_number,email,notes,created_at")
      .eq("tenant_id", tenant)
      .order("created_at", { ascending: false })
      .limit(100);
    if (error) throw new Error("Falha ao consultar clientes.");

    tabContent = (
      <div className="grid max-w-4xl gap-5">
        {search.resultado === "salvo" && (
          <p role="status">
            Cliente salvo! O número de WhatsApp já é reconhecido automaticamente pelo Atendimento
            24h (inclusive para consultas diretas de faturas sem gastar IA).
          </p>
        )}
        {search.resultado === "invalido" && (
          <p role="alert">Informe o nome do cliente e um WhatsApp válido com DDD.</p>
        )}
        {search.resultado === "erro" && (
          <p role="alert">
            Não foi possível cadastrar o cliente (verifique se o WhatsApp já existe).
          </p>
        )}

        <section className="panel grid gap-3 p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold">
                Clientes cadastrados ({contacts?.length ?? 0})
              </h2>
              <p className="muted text-sm">
                Clientes salvos com WhatsApp são atendidos 24h pela Winp e podem consultar faturas e
                documentos diretamente por programação.
              </p>
            </div>
            <Link
              href={`/empresa/${tenant}/clientes?aba=atendimento`}
              className="text-sm font-semibold"
            >
              Abrir Atendimento 24h →
            </Link>
          </div>

          <details className="border-t pt-3">
            <summary className="cursor-pointer font-medium">Cadastrar novo cliente</summary>
            <form action={createClientContact.bind(null, tenant)} className="mt-3 grid gap-3">
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1">
                  Nome / Razão Social
                  <input name="display_name" required maxLength={120} />
                </label>
                <label className="grid gap-1">
                  WhatsApp com DDD (somente números, ex.: 5562999998888)
                  <input name="phone" maxLength={20} placeholder="5562999998888" />
                </label>
              </div>
              <div className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1">
                  CPF / CNPJ
                  <input name="document_number" maxLength={32} />
                </label>
                <label className="grid gap-1">
                  E-mail
                  <input name="email" type="email" maxLength={254} />
                </label>
              </div>
              <label className="grid gap-1">
                Observações
                <textarea name="notes" rows={2} maxLength={1000} />
              </label>
              <button type="submit" className="justify-self-start">
                Salvar cliente
              </button>
            </form>
          </details>

          {contacts && contacts.length > 0 ? (
            <ul className="grid gap-2 border-t pt-3 text-sm">
              {contacts.map((c) => (
                <li key={c.id} className="flex flex-wrap justify-between gap-2 border-b pb-2">
                  <div>
                    <p className="font-semibold">{c.display_name}</p>
                    <p className="muted text-xs">
                      {c.phone ? `WhatsApp: ${c.phone}` : "Sem WhatsApp"}
                      {c.document_number ? ` · Doc: ${c.document_number}` : ""}
                      {c.email ? ` · ${c.email}` : ""}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted border-t pt-3 text-sm">Nenhum cliente cadastrado ainda.</p>
          )}
        </section>
      </div>
    );
  }

  return (
    <div className="grid gap-5">
      <nav aria-label="Subáreas de Clientes" className="flex flex-wrap gap-2 border-b pb-3 text-sm">
        {subTabs.map((tab) => {
          const isCurrent = activeTab === tab.key;
          return (
            <Link
              key={tab.key}
              href={`/empresa/${tenant}/clientes?aba=${tab.key}`}
              aria-current={isCurrent ? "page" : undefined}
              className={`rounded-lg px-3 py-1.5 ${
                isCurrent ? "panel font-semibold" : "muted hover:underline"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </nav>
      {tabContent}
    </div>
  );
}

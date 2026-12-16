import Link from "next/link";
import { requireSession } from "@/lib/access";
import { createDocumentRequest, updateDocumentStatus } from "./documentos-actions";

const statusLabels: Record<string, string> = {
  pending: "Pendente",
  received: "Recebido",
  approved: "Aprovado",
};

export async function Documentos({
  tenant,
  canEdit,
  result,
}: {
  tenant: string;
  canEdit: boolean;
  result?: string;
}) {
  const { supabase } = await requireSession();
  const [docsRes, contactsRes] = await Promise.all([
    supabase
      .from("document_requests")
      .select("id,title,competence,due_date,status,notes,contact:contacts(display_name,phone)")
      .eq("tenant_id", tenant)
      .order("due_date", { ascending: true })
      .limit(50),
    supabase
      .from("contacts")
      .select("id,display_name,phone")
      .eq("tenant_id", tenant)
      .order("display_name")
      .limit(100),
  ]);

  if (docsRes.error || contactsRes.error) {
    throw new Error("Falha ao consultar documentos e obrigações.");
  }

  const docs = docsRes.data ?? [];
  const contacts = contactsRes.data ?? [];

  return (
    <div className="grid max-w-4xl gap-5">
      {result === "salvo" && <p role="status">Solicitação de documento cadastrada.</p>}
      {result === "atualizado" && <p role="status">Status do documento atualizado.</p>}
      {result === "invalido" && <p role="alert">Confira os campos da solicitação.</p>}
      {result === "erro" && <p role="alert">Não foi possível salvar a solicitação.</p>}

      <section className="panel grid gap-4 p-5">
        <div>
          <h2 className="text-lg font-semibold">Solicitações &amp; Obrigações ({docs.length})</h2>
          <p className="muted text-sm">
            Controle de documentos fiscais, contábeis e obrigações por cliente e competência.
          </p>
        </div>

        {canEdit &&
          (contacts.length > 0 ? (
            <details className="border-t pt-3">
              <summary className="cursor-pointer font-medium">
                Nova solicitação de documento
              </summary>
              <form action={createDocumentRequest.bind(null, tenant)} className="mt-3 grid gap-3">
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1">
                    Cliente
                    <select name="contact_id" required>
                      {contacts.map((c) => (
                        <option key={c.id} value={c.id}>
                          {c.display_name}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="grid gap-1">
                    Competência (ex.: 2026-12)
                    <input name="competence" maxLength={20} placeholder="2026-12" />
                  </label>
                </div>
                <div className="grid gap-3 sm:grid-cols-2">
                  <label className="grid gap-1">
                    Documento / Obrigação
                    <input
                      name="title"
                      required
                      maxLength={160}
                      placeholder="Ex.: Extrato bancário e notas fiscais"
                    />
                  </label>
                  <label className="grid gap-1">
                    Prazo (opcional)
                    <input name="due_date" type="date" />
                  </label>
                </div>
                <label className="grid gap-1">
                  Observações
                  <textarea name="notes" rows={2} maxLength={1000} />
                </label>
                <button type="submit" className="justify-self-start">
                  Registrar solicitação
                </button>
              </form>
            </details>
          ) : (
            <p className="muted border-t pt-3 text-sm">
              Cadastre um cliente em{" "}
              <Link href={`/empresa/${tenant}/clientes?aba=base`} className="underline">
                Clientes
              </Link>{" "}
              antes de solicitar documentos.
            </p>
          ))}

        {docs.length > 0 && (
          <ul className="grid gap-2 border-t pt-3 text-sm">
            {docs.map((doc) => {
              const client = doc.contact as unknown as { display_name: string } | null;
              return (
                <li
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-2 border-b pb-2"
                >
                  <div>
                    <p className="font-semibold">
                      {doc.title} {doc.competence ? `(${doc.competence})` : ""}
                    </p>
                    <p className="muted text-xs">
                      {client?.display_name ?? "Cliente"} ·{" "}
                      {doc.due_date ? `Prazo: ${doc.due_date} · ` : ""}
                      {statusLabels[doc.status] ?? doc.status}
                    </p>
                  </div>
                  {canEdit && doc.status !== "approved" && (
                    <div className="flex gap-2">
                      {doc.status === "pending" && (
                        <form action={updateDocumentStatus.bind(null, tenant, doc.id, "received")}>
                          <button type="submit">Marcar recebido</button>
                        </form>
                      )}
                      <form action={updateDocumentStatus.bind(null, tenant, doc.id, "approved")}>
                        <button type="submit">Aprovar</button>
                      </form>
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}

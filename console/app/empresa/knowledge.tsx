import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession } from "@/lib/access";
import {
  formatKnowledgePrice,
  isKnowledgeKind,
  knowledgeKinds,
  knowledgeLimits,
  type KnowledgeEntry,
} from "@/lib/knowledge";
import { saveKnowledge } from "./knowledge-actions";
import { TextPreview } from "./text-preview";

type KnowledgeSearch = { resultado?: string; termo?: string; tipo?: string; pagina?: string };
const pageSize = 25;

function KindOptions() {
  return Object.entries(knowledgeKinds).map(([value, label]) => (
    <option value={value} key={value}>
      {label}
    </option>
  ));
}

function EntryForm({ tenant, entry }: { tenant: string; entry?: KnowledgeEntry }) {
  const kindId = "tipo-" + (entry?.id ?? "novo");
  const bodyId = `conteudo-${entry?.id ?? "novo"}`;
  return (
    <form action={saveKnowledge.bind(null, tenant, entry?.id ?? null)} className="grid gap-3">
      <div className="grid gap-1">
        <label htmlFor={kindId}>Tipo</label>
        <select id={kindId} name="kind" defaultValue={entry?.kind ?? "faq"}>
          <KindOptions />
        </select>
      </div>
      <label className="grid gap-1">
        Título
        <input
          name="title"
          required
          maxLength={knowledgeLimits.title}
          defaultValue={entry?.title}
        />
      </label>
      <div className="grid gap-1">
        <label htmlFor={bodyId}>Conteúdo</label>
        <textarea
          id={bodyId}
          name="body"
          rows={4}
          maxLength={knowledgeLimits.body}
          defaultValue={entry?.body}
        />
      </div>
      <label className="grid gap-1">
        Valor em reais, para registros do tipo Preço
        <input
          name="price"
          inputMode="decimal"
          maxLength={10}
          defaultValue={
            entry?.price_cents == null ? "" : (entry.price_cents / 100).toFixed(2).replace(".", ",")
          }
        />
      </label>
      <button type="submit" className="justify-self-start">
        {entry ? "Salvar registro" : "Cadastrar registro"}
      </button>
    </form>
  );
}

function EntryContent({ entry }: { entry: KnowledgeEntry }) {
  return (
    <>
      <p className="muted text-sm">{knowledgeKinds[entry.kind]}</p>
      {entry.price_cents !== null && (
        <p className="mt-2 font-semibold">{formatKnowledgePrice.format(entry.price_cents / 100)}</p>
      )}
      <p className="mt-2 whitespace-pre-wrap break-words">{entry.body}</p>
    </>
  );
}

export async function Knowledge({
  tenant,
  canEdit,
  search,
}: {
  tenant: string;
  canEdit: boolean;
  search: KnowledgeSearch;
}) {
  const { supabase } = await requireSession();
  const path = `/empresa/${tenant}/conhecimento`;
  const page = search.pagina === undefined ? 1 : Number(search.pagina);
  if (!Number.isSafeInteger(page) || page < 1 || page > 100000) notFound();
  const offset = (page - 1) * pageSize;

  const term = typeof search.termo === "string" ? search.termo.trim() : "";
  const kind = isKnowledgeKind(search.tipo) ? search.tipo : "faq";
  const lookup =
    Boolean(term) && term.length <= knowledgeLimits.title && isKnowledgeKind(search.tipo);

  const [{ data, error }, match, agents] = await Promise.all([
    supabase
      .from("knowledge")
      .select("id,title,kind,body,price_cents")
      .eq("tenant_id", tenant)
      .order("created_at", { ascending: false })
      .order("id")
      .range(offset, offset + pageSize)
      .overrideTypes<KnowledgeEntry[]>(),
    lookup
      ? supabase
          .rpc("lookup_knowledge", { company_id: tenant, entry_kind: kind, entry_title: term })
          .maybeSingle()
          .overrideTypes<KnowledgeEntry>()
      : null,
    canEdit
      ? supabase
          .from("agents")
          .select("id,name,enabled")
          .eq("tenant_id", tenant)
          .order("name")
          .order("id")
      : null,
  ]);
  if (error) throw new Error("Falha ao consultar a base de conhecimento.");
  const entry = match?.data;
  const pageUrl = (number: number) => {
    const params = new URLSearchParams({ pagina: String(number) });
    if (lookup) {
      params.set("tipo", kind);
      params.set("termo", term);
    }
    return `${path}?${params}`;
  };

  return (
    <div className="grid max-w-3xl gap-4">
      {search.resultado === "salvo" && <p role="status">Registro salvo.</p>}
      {search.resultado === "invalido" && (
        <p role="alert">Confira título, conteúdo e valor conforme o tipo do registro.</p>
      )}
      {search.resultado === "erro" && (
        <p role="alert">Falha ao salvar o registro. Tente novamente.</p>
      )}
      <section className="panel grid gap-3 p-5" aria-labelledby="consulta-conhecimento">
        <h2 id="consulta-conhecimento" className="font-semibold">
          Consultar a base
        </h2>
        <form
          action={path}
          method="get"
          className="grid gap-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-end"
        >
          <div className="grid gap-1">
            <label htmlFor="tipo-consulta">Tipo da consulta</label>
            <select id="tipo-consulta" name="tipo" defaultValue={kind}>
              <KindOptions />
            </select>
          </div>
          <label className="grid gap-1">
            Título da consulta
            <input
              name="termo"
              required
              maxLength={knowledgeLimits.title}
              defaultValue={term.slice(0, knowledgeLimits.title)}
            />
          </label>
          <button type="submit">Consultar</button>
        </form>
        {match?.error && (
          <p role="alert">Consulta indisponível. Tente novamente ou fale com um atendente.</p>
        )}
        {lookup && !match?.error && (
          <div aria-live="polite">
            {entry ? (
              <>
                <h3 className="font-semibold">{entry.title}</h3>
                <EntryContent entry={entry} />
              </>
            ) : (
              <p>
                Não encontrei informação confirmada na base desta empresa. Posso encaminhar você
                para um atendente.
              </p>
            )}
          </div>
        )}
      </section>
      {agents?.error && <p role="alert">Prévia indisponível. Falha ao consultar os agentes.</p>}
      {agents?.data && <TextPreview key={tenant} tenant={tenant} agents={agents.data} />}
      {canEdit && (
        <details className="panel p-5">
          <summary className="mb-3 cursor-pointer font-semibold">Novo registro</summary>
          <EntryForm tenant={tenant} />
        </details>
      )}
      {!data.length && <p className="panel muted p-5">Nenhum registro nesta página.</p>}
      {data.slice(0, pageSize).map((item) => (
        <article key={item.id} className="panel min-w-0 p-5">
          <h2 className="break-words text-lg font-semibold">{item.title}</h2>
          <EntryContent entry={item} />
          {canEdit && (
            <details className="mt-3">
              <summary className="mb-3 cursor-pointer">Editar registro</summary>
              <EntryForm tenant={tenant} entry={item} />
            </details>
          )}
        </article>
      ))}
      {(page > 1 || data.length > pageSize) && (
        <nav aria-label="Paginação do conhecimento" className="flex gap-2">
          {page > 1 && <Link href={pageUrl(page - 1)}>Anterior</Link>}
          {data.length > pageSize && page < 100000 && <Link href={pageUrl(page + 1)}>Próxima</Link>}
        </nav>
      )}
    </div>
  );
}

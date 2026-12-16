import { requireSession } from "@/lib/access";
import { BrainAssistant } from "./brain-assistant";
import { createContentDraft, createProduct, decideAction } from "./gestao-actions";

const brl = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });

const actionLabels: Record<string, string> = {
  product: "Cadastro de produto/estoque",
  ledger: "Lançamento financeiro",
  content: "Rascunho de conteúdo",
};

export async function CerebroView({
  tenant,
  canEdit,
  result,
}: {
  tenant: string;
  canEdit: boolean;
  result?: string;
}) {
  const { supabase } = await requireSession();
  const { data: pendingActions, error } = await supabase
    .from("business_actions")
    .select("id,action_kind,summary,payload,created_at")
    .eq("tenant_id", tenant)
    .eq("status", "pending")
    .order("created_at", { ascending: false })
    .limit(20);
  if (error) throw new Error("Falha ao consultar propostas da IA.");

  return (
    <div className="grid max-w-4xl gap-5">
      {result === "confirmada" && (
        <p role="status">Proposta da IA confirmada e aplicada na base da empresa.</p>
      )}
      {result === "rejeitada" && <p role="status">Proposta da IA rejeitada.</p>}
      {result === "erro" && (
        <p role="alert">Não foi possível concluir a ação. Verifique os módulos ativos.</p>
      )}

      {canEdit ? (
        <BrainAssistant tenant={tenant} />
      ) : (
        <section className="panel p-5 text-sm">
          <p className="muted">
            O Assistente IA de Gestão e a aprovação de propostas são restritos ao administrador da
            empresa.
          </p>
        </section>
      )}

      <section className="panel grid gap-3 p-5" aria-labelledby="propostas-ia-cerebro">
        <h2 id="propostas-ia-cerebro" className="text-lg font-semibold">
          Propostas pendentes da IA ({pendingActions?.length ?? 0})
        </h2>
        <p className="muted text-sm">
          Consultas diretas (faturas, horários, saldos) rodam por programação sem custo de IA.
          Alterações sugeridas pela IA aguardam sua confirmação aqui.
        </p>
        {pendingActions && pendingActions.length > 0 ? (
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
        ) : (
          <p className="muted border-t pt-3 text-sm">Nenhuma proposta pendente no momento.</p>
        )}
      </section>
    </div>
  );
}

export async function EstoqueView({
  tenant,
  canEdit,
  result,
}: {
  tenant: string;
  canEdit: boolean;
  result?: string;
}) {
  const { supabase } = await requireSession();
  const { data: products, error } = await supabase
    .from("products")
    .select("id,name,sku,price_cents,stock,min_stock")
    .eq("tenant_id", tenant)
    .eq("archived", false)
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error("Falha ao consultar produtos.");

  const list = products ?? [];
  const lowStock = list.filter((p) => p.stock <= p.min_stock).length;

  return (
    <div className="grid max-w-4xl gap-5">
      {result === "produto" && <p role="status">Produto cadastrado no estoque.</p>}
      {result === "invalido" && <p role="alert">Confira os campos do produto.</p>}
      {result === "erro" && <p role="alert">Não foi possível cadastrar o produto.</p>}

      <section className="panel grid gap-4 p-5">
        <h2 className="text-lg font-semibold">Produtos &amp; Estoque ({list.length})</h2>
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
        {list.length > 0 ? (
          <ul className="grid gap-2 border-t pt-3 text-sm">
            {list.map((item) => (
              <li key={item.id} className="flex flex-wrap justify-between gap-2 border-b pb-2">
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
        ) : (
          <p className="muted border-t pt-3 text-sm">Nenhum produto cadastrado.</p>
        )}
      </section>
    </div>
  );
}

export async function ConteudoView({
  tenant,
  canEdit,
  result,
}: {
  tenant: string;
  canEdit: boolean;
  result?: string;
}) {
  const { supabase } = await requireSession();
  const { data: drafts, error } = await supabase
    .from("content_drafts")
    .select("id,channel,title,status,updated_at")
    .eq("tenant_id", tenant)
    .order("updated_at", { ascending: false })
    .limit(50);
  if (error) throw new Error("Falha ao consultar rascunhos de conteúdo.");

  const list = drafts ?? [];

  return (
    <div className="grid max-w-4xl gap-5">
      {result === "conteudo" && <p role="status">Rascunho de conteúdo salvo.</p>}
      {result === "invalido" && <p role="alert">Confira os campos do rascunho.</p>}
      {result === "erro" && <p role="alert">Não foi possível salvar o rascunho.</p>}

      <section className="panel grid gap-4 p-5">
        <h2 className="text-lg font-semibold">Marketing &amp; Conteúdo ({list.length})</h2>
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
        {list.length > 0 ? (
          <ul className="grid gap-2 border-t pt-3 text-sm">
            {list.map((draft) => (
              <li key={draft.id} className="flex flex-wrap justify-between gap-2 border-b pb-2">
                <span>
                  <strong>{draft.channel}:</strong> {draft.title}
                </span>
                <span className="muted">
                  {draft.status === "planned" ? "Planejado" : "Rascunho"}
                </span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted border-t pt-3 text-sm">Nenhum rascunho cadastrado.</p>
        )}
      </section>
    </div>
  );
}

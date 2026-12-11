import { requireSession } from "@/lib/access";
import { saveChannelSettings } from "./integrations-actions";

const channelStatusLabels: Record<string, string> = {
  draft: "Rascunho (não recebe mensagens)",
  testing: "Em teste (piloto ativo)",
  active: "Ativo em produção",
  suspended: "Suspenso",
};

const providerLabels: Record<string, string> = {
  whatsapp: "WhatsApp Cloud API",
  telephone: "Telefonia",
};

export async function Integrations({
  tenant,
  canEdit,
  result,
}: {
  tenant: string;
  canEdit: boolean;
  result?: string;
}) {
  const { supabase } = await requireSession();
  const { data, error } = await supabase
    .from("channels")
    .select("id,provider,provider_number_id,status,display_label,daily_ai_limit,handoff_message")
    .eq("tenant_id", tenant)
    .order("created_at", { ascending: true });

  if (error) throw new Error("Falha ao consultar canais da empresa.");
  const channels = data ?? [];

  return (
    <div className="grid max-w-3xl gap-4">
      {result === "salvo" && <p role="status">Configurações do canal atualizadas.</p>}
      {result === "invalido" && (
        <p role="alert">Confira o rótulo e a mensagem de encaminhamento humano.</p>
      )}
      {result === "erro" && <p role="alert">Não foi possível salvar as configurações do canal.</p>}

      {!channels.length ? (
        <section className="panel grid gap-2 p-5">
          <h2 className="text-lg font-semibold">Nenhum canal oficial vinculado</h2>
          <p className="muted text-sm">
            O vínculo de um número oficial (WhatsApp Cloud API ou telefonia) é feito pela
            administração da plataforma após validação do aplicativo Meta e do número piloto da
            empresa.
          </p>
        </section>
      ) : (
        channels.map((channel) => (
          <article key={channel.id} className="panel grid gap-3 p-5">
            <div>
              <h2 className="text-lg font-semibold">
                {channel.display_label || (providerLabels[channel.provider] ?? channel.provider)}
              </h2>
              <p className="muted text-sm">
                {providerLabels[channel.provider] ?? channel.provider} ·{" "}
                {channelStatusLabels[channel.status] ?? channel.status}
              </p>
              <p className="muted mt-1 text-sm">
                Identificador do número: <code>{channel.provider_number_id}</code> · Limite diário
                de IA: {channel.daily_ai_limit} respostas/dia UTC
              </p>
            </div>

            {canEdit ? (
              <form
                action={saveChannelSettings.bind(null, tenant, channel.id)}
                className="grid gap-3 border-t pt-3"
              >
                <label className="grid gap-1">
                  Nome do canal no painel
                  <input
                    name="display_label"
                    maxLength={120}
                    defaultValue={channel.display_label}
                    placeholder="Ex.: WhatsApp Piloto Winp"
                  />
                </label>
                <label className="grid gap-1">
                  Mensagem enviada ao encaminhar para humano
                  <textarea
                    name="handoff_message"
                    rows={3}
                    required
                    maxLength={1000}
                    defaultValue={channel.handoff_message}
                  />
                </label>
                <button type="submit" className="justify-self-start">
                  Salvar ajustes do canal
                </button>
              </form>
            ) : (
              <p className="text-sm">Mensagem de transferência humana: {channel.handoff_message}</p>
            )}
          </article>
        ))
      )}
    </div>
  );
}

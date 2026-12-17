import Link from "next/link";
import { isUuid, requireSession } from "@/lib/access";
import {
  acknowledgeTriageAlert,
  sendHumanReply,
  updateConversationStatus,
} from "./central-actions";

const triageLabels: Record<string, string> = {
  normal: "🟢 Normal",
  moderate: "🟡 Moderado",
  urgent: "🟠 Urgente",
  emergency: "🔴 Emergência",
};

const statusLabels: Record<string, string> = {
  waiting: "Aguardando",
  ai: "IA",
  human: "Atendimento humano",
  closed: "Encerrada",
};

const filterOptions = [
  { key: "todas", label: "Todas" },
  { key: "human", label: "Humano" },
  { key: "waiting", label: "Aguardando" },
  { key: "ai", label: "IA" },
  { key: "closed", label: "Encerradas" },
] as const;

const senderLabels: Record<string, string> = {
  customer: "Cliente",
  ai: "IA",
  human: "Equipe",
  system: "Sistema",
};

const deliveryLabels: Record<string, string> = {
  received: "Recebida",
  pending: "Envio pendente",
  sent: "Enviada",
  failed: "Falha no envio",
};

const dateFormatter = new Intl.DateTimeFormat("pt-BR", {
  day: "2-digit",
  month: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
});

type CentralSearch = {
  conversa?: string;
  status?: string;
  resultado?: string;
};

interface ConversationRow {
  id: string;
  status: string;
  triage_level: string;
  ai_summary: string | null;
  handoff_reason: string | null;
  last_message_at: string;
  contact: { display_name: string; phone: string | null } | null;
}

interface TriageAlertRow {
  id: string;
  conversation_id: string;
  severity: string;
  summary: string;
  notified_contact: string;
  email_delivery_status?: string;
  escalation_status?: string;
  created_at: string;
}

interface MessageRow {
  id: string;
  direction: string;
  body: string;
  sender_type: string;
  delivery_status: string;
  delivery_error: string | null;
  created_at: string;
}

export async function Central({ tenant, search }: { tenant: string; search: CentralSearch }) {
  const { supabase } = await requireSession();
  const basePath = `/empresa/${tenant}/central`;
  const statusFilter =
    search.status && ["waiting", "ai", "human", "closed"].includes(search.status)
      ? search.status
      : "todas";

  let query = supabase
    .from("conversations")
    .select(
      "id,status,triage_level,ai_summary,handoff_reason,last_message_at,contact:contacts(display_name,phone)",
    )
    .eq("tenant_id", tenant)
    .order("last_message_at", { ascending: false })
    .order("id", { ascending: false })
    .limit(50);

  if (statusFilter !== "todas") {
    query = query.eq("status", statusFilter);
  }

  const [{ data: rawConversations, error }, alertsRes] = await Promise.all([
    query,
    supabase
      .from("triage_alerts")
      .select(
        "id,conversation_id,severity,summary,notified_contact,email_delivery_status,escalation_status,created_at",
      )
      .eq("tenant_id", tenant)
      .is("acknowledged_at", null)
      .order("created_at", { ascending: false })
      .limit(20),
  ]);
  if (error) throw new Error("Falha ao consultar conversas.");
  const openAlerts: TriageAlertRow[] = alertsRes.error ? [] : (alertsRes.data ?? []);

  const conversations: ConversationRow[] = (rawConversations ?? []).map((item) => ({
    id: item.id,
    status: item.status,
    triage_level: item.triage_level ?? "normal",
    ai_summary: item.ai_summary ?? null,
    handoff_reason: item.handoff_reason,
    last_message_at: item.last_message_at,
    contact: item.contact as unknown as { display_name: string; phone: string | null } | null,
  }));

  const requestedId =
    typeof search.conversa === "string" && isUuid(search.conversa) ? search.conversa : null;
  const selected =
    conversations.find((item) => item.id === requestedId) ?? conversations[0] ?? null;

  let messages: MessageRow[] = [];
  if (selected) {
    const { data: messageRows, error: messageError } = await supabase
      .from("messages")
      .select("id,direction,body,sender_type,delivery_status,delivery_error,created_at")
      .eq("tenant_id", tenant)
      .eq("conversation_id", selected.id)
      .order("created_at", { ascending: true })
      .order("id", { ascending: true })
      .limit(100);
    if (messageError) throw new Error("Falha ao consultar mensagens da conversa.");
    messages = messageRows ?? [];
  }

  const conversationHref = (id: string) => {
    const params = new URLSearchParams();
    if (statusFilter !== "todas") params.set("status", statusFilter);
    params.set("conversa", id);
    return `${basePath}?${params}`;
  };

  return (
    <div className="grid gap-4">
      <nav aria-label="Filtrar conversas por situação" className="flex flex-wrap gap-2">
        {filterOptions.map((option) => {
          const href =
            option.key === "todas"
              ? basePath
              : `${basePath}?status=${encodeURIComponent(option.key)}`;
          const active = statusFilter === option.key;
          return (
            <Link
              key={option.key}
              href={href}
              aria-current={active ? "page" : undefined}
              className="panel px-3 py-1.5 text-sm font-medium"
            >
              {option.label}
            </Link>
          );
        })}
      </nav>

      {search.resultado === "status_salvo" && <p role="status">Situação da conversa atualizada.</p>}
      {search.resultado === "alerta_confirmado" && (
        <p role="status">Recebimento do alerta de plantão confirmado pela equipe.</p>
      )}
      {openAlerts.length > 0 && (
        <section className="panel grid gap-3 p-4" aria-label="Alertas de plantão pendentes">
          <h2 className="text-base font-semibold">
            Alertas de plantão aguardando confirmação ({openAlerts.length})
          </h2>
          <ul className="grid gap-2 text-sm">
            {openAlerts.map((alert) => (
              <li
                key={alert.id}
                className="flex flex-wrap items-center justify-between gap-2 border-t pt-2"
              >
                <div>
                  <p className="font-semibold">
                    {triageLabels[alert.severity] ?? alert.severity} — {alert.summary}
                  </p>
                  <p className="muted text-xs">
                    Acionado: {alert.notified_contact || "Equipe de plantão"} ·{" "}
                    {alert.email_delivery_status === "sent"
                      ? "E-mail Brevo enviado"
                      : alert.email_delivery_status === "failed"
                        ? "Falha no e-mail"
                        : "Painel"}
                    {alert.escalation_status === "escalated"
                      ? " · Escalonado ao secundário"
                      : alert.escalation_status === "pending"
                        ? " · Escalonamento armado"
                        : ""}{" "}
                    · {dateFormatter.format(new Date(alert.created_at))}
                  </p>
                </div>
                <form action={acknowledgeTriageAlert.bind(null, tenant, alert.id)}>
                  <button type="submit">Confirmar recebimento</button>
                </form>
              </li>
            ))}
          </ul>
        </section>
      )}
      {search.resultado === "enviada" && (
        <p role="status">Resposta gravada e enviada pelo canal oficial.</p>
      )}
      {search.resultado === "sem_canal" && (
        <p role="alert">
          Resposta gravada na Central, mas não enviada ao WhatsApp porque o canal oficial ou o token
          Meta ainda não está configurado neste servidor.
        </p>
      )}
      {search.resultado === "falha_envio" && (
        <p role="alert">
          Resposta gravada na Central, mas o envio pela Meta Cloud API falhou. Confira o detalhe na
          mensagem abaixo.
        </p>
      )}
      {search.resultado === "invalido" && (
        <p role="alert">Confira o texto da mensagem ou a ação solicitada.</p>
      )}
      {search.resultado === "erro" && (
        <p role="alert">Não foi possível concluir a ação. Tente novamente.</p>
      )}

      {!conversations.length ? (
        <p className="panel muted p-5">Nenhuma conversa encontrada para este filtro.</p>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[19rem_minmax(0,1fr)]">
          <ul className="grid content-start gap-2" aria-label="Lista de conversas">
            {conversations.map((item) => {
              const isSelected = selected?.id === item.id;
              return (
                <li key={item.id} className="panel p-4">
                  <Link
                    href={conversationHref(item.id)}
                    aria-current={isSelected ? "true" : undefined}
                    className="block"
                  >
                    <p className="font-semibold">{item.contact?.display_name ?? "Contato"}</p>
                    <p className="muted mt-1 text-xs">
                      {triageLabels[item.triage_level] ?? item.triage_level} ·{" "}
                      {statusLabels[item.status] ?? item.status} ·{" "}
                      {dateFormatter.format(new Date(item.last_message_at))}
                    </p>
                  </Link>
                </li>
              );
            })}
          </ul>

          {selected && (
            <section
              className="panel grid content-start gap-4 p-5"
              aria-label="Detalhes da conversa"
            >
              <header className="flex flex-wrap items-start justify-between gap-3 border-b pb-4">
                <div>
                  <h2 className="text-xl font-semibold">
                    {selected.contact?.display_name ?? "Contato"}
                  </h2>
                  <p className="muted text-sm">
                    {selected.contact?.phone ? `WhatsApp: ${selected.contact.phone} · ` : ""}
                    {triageLabels[selected.triage_level] ?? selected.triage_level} · Situação:{" "}
                    {statusLabels[selected.status] ?? selected.status}
                  </p>
                  {selected.ai_summary && (
                    <p className="mt-1 text-sm">
                      <strong>Resumo para a equipe:</strong> {selected.ai_summary}
                    </p>
                  )}
                  {selected.handoff_reason && (
                    <p className="mt-1 text-sm">
                      Motivo do encaminhamento: {selected.handoff_reason}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {selected.status !== "human" && (
                    <form action={updateConversationStatus.bind(null, tenant, selected.id)}>
                      <input type="hidden" name="status" value="human" />
                      <input
                        type="hidden"
                        name="reason"
                        value="Atendimento assumido pela equipe na Central."
                      />
                      <button type="submit">Assumir atendimento</button>
                    </form>
                  )}
                  {selected.status !== "ai" && (
                    <form action={updateConversationStatus.bind(null, tenant, selected.id)}>
                      <input type="hidden" name="status" value="ai" />
                      <button type="submit">Devolver à IA</button>
                    </form>
                  )}
                  {selected.status !== "closed" && (
                    <form action={updateConversationStatus.bind(null, tenant, selected.id)}>
                      <input type="hidden" name="status" value="closed" />
                      <button type="submit">Encerrar</button>
                    </form>
                  )}
                </div>
              </header>

              <ol className="grid gap-3" aria-label="Histórico de mensagens">
                {!messages.length && (
                  <li className="muted text-sm">Nenhuma mensagem registrada nesta conversa.</li>
                )}
                {messages.map((message) => (
                  <li key={message.id} className="panel p-3.5">
                    <div className="muted mb-1 flex flex-wrap justify-between gap-2 text-xs">
                      <span>
                        {senderLabels[message.sender_type] ?? message.sender_type} ·{" "}
                        {message.direction === "inbound" ? "Entrada" : "Saída"}
                      </span>
                      <span>
                        {deliveryLabels[message.delivery_status] ?? message.delivery_status} ·{" "}
                        {dateFormatter.format(new Date(message.created_at))}
                      </span>
                    </div>
                    <p className="whitespace-pre-wrap break-words">{message.body}</p>
                    {message.delivery_error && (
                      <p role="alert" className="mt-2 text-xs">
                        Erro de entrega: {message.delivery_error}
                      </p>
                    )}
                  </li>
                ))}
              </ol>

              <form
                action={sendHumanReply.bind(null, tenant, selected.id)}
                className="grid gap-2 border-t pt-4"
              >
                <label htmlFor="human-reply-body" className="font-semibold">
                  Responder como equipe
                </label>
                <p className="muted text-xs">
                  Ao responder pela Central, a conversa entra em atendimento humano para evitar
                  respostas simultâneas da IA.
                </p>
                <textarea
                  id="human-reply-body"
                  name="body"
                  rows={3}
                  maxLength={4096}
                  required
                  placeholder="Escreva a resposta para enviar ao cliente..."
                />
                <button type="submit" className="justify-self-start">
                  Enviar resposta humana
                </button>
              </form>
            </section>
          )}
        </div>
      )}
    </div>
  );
}

"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { isUuid, requireSession } from "@/lib/access";
import { deliverQueuedHumanReply } from "@/lib/meta-whatsapp";

const allowedStatuses = new Set(["human", "ai", "closed"]);

export async function updateConversationStatus(
  tenant: string,
  conversationId: string,
  form: FormData,
) {
  if (!isUuid(tenant) || !isUuid(conversationId)) notFound();
  const { supabase, userId } = await requireSession();
  const membership = await supabase
    .from("memberships")
    .select("role")
    .eq("tenant_id", tenant)
    .eq("user_id", userId)
    .maybeSingle();
  if (membership.error) throw new Error("Falha ao verificar permissão.");
  if (!membership.data) notFound();

  const nextStatus = form.get("status");
  const reason = form.get("reason");
  const path = `/empresa/${tenant}/central`;
  if (typeof nextStatus !== "string" || !allowedStatuses.has(nextStatus)) {
    redirect(`${path}?conversa=${conversationId}&resultado=invalido`);
  }

  const { data, error } = await supabase.rpc("transition_conversation_status", {
    company_id: tenant,
    target_conversation_id: conversationId,
    next_status: nextStatus,
    reason: typeof reason === "string" && reason.trim() ? reason.trim().slice(0, 300) : null,
  });
  if (error || data !== true) {
    redirect(`${path}?conversa=${conversationId}&resultado=erro`);
  }

  revalidatePath(path);
  redirect(`${path}?conversa=${conversationId}&resultado=status_salvo`);
}

interface QueuedReplyPayload {
  message_id: string;
  conversation_id: string;
  channel_id: string | null;
  phone_number_id: string | null;
  channel_status: string | null;
  recipient_phone: string | null;
}

export async function sendHumanReply(tenant: string, conversationId: string, form: FormData) {
  if (!isUuid(tenant) || !isUuid(conversationId)) notFound();
  const { supabase, userId } = await requireSession();
  const membership = await supabase
    .from("memberships")
    .select("role")
    .eq("tenant_id", tenant)
    .eq("user_id", userId)
    .maybeSingle();
  if (membership.error) throw new Error("Falha ao verificar permissão.");
  if (!membership.data) notFound();

  const rawBody = form.get("body");
  const path = `/empresa/${tenant}/central`;
  if (typeof rawBody !== "string") {
    redirect(`${path}?conversa=${conversationId}&resultado=invalido`);
  }
  const body = rawBody.trim();
  if (!body || body.length > 4096) {
    redirect(`${path}?conversa=${conversationId}&resultado=invalido`);
  }

  const { data, error } = await supabase.rpc("queue_human_reply", {
    company_id: tenant,
    target_conversation_id: conversationId,
    reply_body: body,
  });
  if (error || !data || typeof data !== "object") {
    redirect(`${path}?conversa=${conversationId}&resultado=erro`);
  }

  const queued = data as QueuedReplyPayload;
  const deliveryResult = await deliverQueuedHumanReply({
    tenantId: tenant,
    messageId: queued.message_id,
    channelId: queued.channel_id,
    phoneNumberId: queued.phone_number_id,
    channelStatus: queued.channel_status,
    recipientPhone: queued.recipient_phone,
    body,
    supabaseUrl: process.env.SUPABASE_URL ?? process.env.NEXT_PUBLIC_SUPABASE_URL,
    supabaseSecretKey: process.env.SUPABASE_SECRET_KEY,
    metaAccessToken: process.env.META_ACCESS_TOKEN,
    metaApiVersion: process.env.META_GRAPH_API_VERSION,
  });

  revalidatePath(path);
  revalidatePath(`/empresa/${tenant}/clientes`);
  redirect(`${path}?conversa=${conversationId}&resultado=${deliveryResult}`);
}

export async function acknowledgeTriageAlert(tenant: string, alertId: string) {
  if (!isUuid(tenant) || !isUuid(alertId)) notFound();
  const { supabase } = await requireSession();
  const { data, error } = await supabase.rpc("acknowledge_triage_alert", {
    company_id: tenant,
    target_alert_id: alertId,
  });
  const path = `/empresa/${tenant}/clientes?aba=atendimento`;
  if (error || data !== true) {
    redirect(`${path}&resultado=erro`);
  }
  revalidatePath(`/empresa/${tenant}/central`);
  revalidatePath(`/empresa/${tenant}/clientes`);
  redirect(`${path}&resultado=alerta_confirmado`);
}

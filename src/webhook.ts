import { sendBrevoAlertEmail } from "./brevo-client.ts";
import { tryDeterministicReply, type CustomerInvoiceRecord } from "./deterministic-router.ts";
import { sendWhatsAppText } from "./meta-client.ts";
import {
  defaultOpenAiModel,
  generateWhatsAppReply,
  type AgentContext,
  type ConversationTurn,
  type KnowledgeContextItem,
  type ProtocolContext,
  type TriageLevel,
} from "./whatsapp-ai.ts";

export interface MetaEnvelope {
  entry?: Array<{
    changes?: Array<{
      value?: {
        metadata?: { phone_number_id?: string };
        messages?: Array<{
          id?: string;
          from?: string;
          type?: string;
          text?: { body?: string };
          audio?: { id?: string };
          image?: { id?: string };
          document?: { id?: string };
        }>;
      };
    }>;
  }>;
}

export interface InboundMessage {
  providerNumberId: string;
  providerMessageId: string;
  customerRef: string;
  kind: "text" | "audio" | "image" | "document" | "other";
  body: string | null;
  mediaRef: string | null;
}

export function extractMessages(envelope: MetaEnvelope): InboundMessage[] {
  const result: InboundMessage[] = [];
  for (const entry of envelope.entry ?? [])
    for (const change of entry.changes ?? []) {
      const value = change.value;
      const providerNumberId = value?.metadata?.phone_number_id;
      if (!providerNumberId) continue;
      for (const message of value?.messages ?? []) {
        if (!message.id || !message.from || !/^\d{8,20}$/.test(message.from)) continue;
        const kind = ["text", "audio", "image", "document"].includes(message.type ?? "")
          ? (message.type as InboundMessage["kind"])
          : "other";
        result.push({
          providerNumberId,
          providerMessageId: message.id,
          customerRef: message.from,
          kind,
          body: kind === "text" ? (message.text?.body ?? "").slice(0, 10000) : null,
          mediaRef:
            kind === "audio"
              ? (message.audio?.id ?? null)
              : kind === "image"
                ? (message.image?.id ?? null)
                : kind === "document"
                  ? (message.document?.id ?? null)
                  : null,
        });
      }
    }
  return result;
}

function equalText(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  if (left.length !== right.length) return false;
  let difference = 0;
  for (let i = 0; i < left.length; i++) difference |= left[i] ^ right[i];
  return difference === 0;
}

export function verifyChallenge(url: URL, configuredToken: string | undefined): Response {
  const mode = url.searchParams.get("hub.mode");
  const token = url.searchParams.get("hub.verify_token");
  const challenge = url.searchParams.get("hub.challenge");
  if (!configuredToken) return new Response("unavailable", { status: 503 });
  if (mode !== "subscribe" || !token || !equalText(token, configuredToken) || !challenge)
    return new Response("forbidden", { status: 403 });
  return new Response(challenge, { headers: { "content-type": "text/plain; charset=utf-8" } });
}

export async function verifySignature(
  body: ArrayBuffer,
  header: string | null,
  appSecret: string | undefined,
): Promise<boolean> {
  if (!appSecret || !header || !/^sha256=[a-f0-9]{64}$/i.test(header)) return false;
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(appSecret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const signature = await crypto.subtle.sign("HMAC", key, body);
  const expected = `sha256=${Array.from(new Uint8Array(signature), (byte) => byte.toString(16).padStart(2, "0")).join("")}`;
  return equalText(header.toLowerCase(), expected);
}

export interface SupabaseIngest {
  url?: string;
  secretKey?: string;
  openaiApiKey?: string;
  openaiModel?: string;
  metaAccessToken?: string;
  metaApiVersion?: string;
  brevoApiKey?: string;
  brevoFromEmail?: string;
  brevoFromName?: string;
  waitUntil?: (promise: Promise<unknown>) => void;
}

interface PreparedTurnBase {
  action: "invalid" | "ignored" | "duplicate" | "human_only" | "handoff" | "respond";
  reason?: string;
}

interface PreparedOutboundTurn extends PreparedTurnBase {
  action: "handoff" | "respond";
  tenant_id: string;
  tenant_name: string;
  channel_id: string;
  conversation_id: string;
  inbound_message_id: string;
  phone_number_id: string;
  sender_phone: string;
  handoff_message: string;
  channel_access_token?: string | null;
  agent?: AgentContext;
  knowledge?: KnowledgeContextItem[];
  history?: ConversationTurn[];
  protocol?: ProtocolContext | null;
  open_invoices?: CustomerInvoiceRecord[];
}

function supabaseOrigin(value: string | undefined): string | null {
  if (!value) return null;
  try {
    const url = new URL(value);
    if (
      url.protocol !== "https:" ||
      !url.hostname.endsWith(".supabase.co") ||
      url.username ||
      url.password ||
      url.search ||
      url.hash ||
      url.pathname !== "/"
    )
      return null;
    return url.origin;
  } catch {
    return null;
  }
}

function supabaseHeaders(secretKey: string): Record<string, string> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    apikey: secretKey,
  };
  if (secretKey.split(".").length === 3) headers.authorization = `Bearer ${secretKey}`;
  return headers;
}

async function callSupabaseRpc(
  origin: string,
  secretKey: string,
  rpcName: string,
  payload: Record<string, unknown>,
  transport: typeof fetch,
): Promise<Response> {
  return transport(`${origin}/rest/v1/rpc/${rpcName}`, {
    method: "POST",
    headers: supabaseHeaders(secretKey),
    body: JSON.stringify(payload),
    signal: AbortSignal.timeout(8000),
  });
}

async function processPreparedTurn(
  origin: string,
  secretKey: string,
  turn: PreparedOutboundTurn,
  inboundText: string,
  target: SupabaseIngest,
  transport: typeof fetch,
): Promise<void> {
  let senderType: "ai" | "system" = "system";
  let replyText = turn.handoff_message;
  let nextStatus: "ai" | "human" = "human";
  let handoffReason: string | null = turn.reason ?? null;
  let auditAction: string | null = null;
  let inputTokens = 0;
  let outputTokens = 0;
  let triageLevel: TriageLevel = "normal";
  let aiSummary: string | null = null;
  let createAlert = false;
  let notifiedContact: string | null = null;
  let notifiedEmail: string | null = null;
  let emailDeliveryStatus: "not_sent" | "sent" | "failed" = "not_sent";
  let emailDeliveryError: string | null = null;

  // Codigo Primeiro (0 tokens de IA): resolve faturas/2a via e horario por programacao
  const deterministic = tryDeterministicReply({
    tenantName: turn.tenant_name,
    customerMessage: inboundText,
    businessHours: turn.protocol?.business_hours,
    openInvoices: turn.open_invoices,
  });

  if (deterministic) {
    senderType = "system";
    replyText = deterministic.reply;
    nextStatus = "ai";
    handoffReason = null;
    auditAction = `whatsapp_deterministic_${deterministic.intent}`;
    aiSummary = `Respondido por programação (${deterministic.intent}) sem gasto de IA.`;
  } else if (turn.action === "handoff") {
    auditAction = `whatsapp_auto_handoff_${turn.reason ?? "default"}`;
  } else if (turn.action === "respond" && turn.agent) {
    if (!target.openaiApiKey?.trim()) {
      handoffReason = "OpenAI não configurada no ambiente do Worker.";
      auditAction = "whatsapp_ai_unconfigured";
    } else {
      const aiResult = await generateWhatsAppReply({
        apiKey: target.openaiApiKey,
        model: target.openaiModel?.trim() || defaultOpenAiModel,
        tenantName: turn.tenant_name,
        agent: turn.agent,
        knowledge: turn.knowledge ?? [],
        history: turn.history ?? [],
        customerMessage: inboundText,
        protocol: turn.protocol ?? null,
        transport,
      });
      inputTokens = aiResult.inputTokens;
      outputTokens = aiResult.outputTokens;
      triageLevel = aiResult.severity;
      aiSummary = aiResult.summary || null;

      if (triageLevel === "moderate") {
        createAlert = true;
        notifiedContact = turn.protocol?.secondary_contact_name || "Plantão secundário";
        notifiedEmail = turn.protocol?.secondary_contact_email?.trim() || null;
      } else if (triageLevel === "urgent" || triageLevel === "emergency") {
        createAlert = true;
        notifiedContact = turn.protocol?.primary_contact_name || "Plantão principal";
        notifiedEmail = turn.protocol?.primary_contact_email?.trim() || null;
      }

      if (createAlert && notifiedEmail && triageLevel !== "normal") {
        const emailResult = await sendBrevoAlertEmail({
          apiKey: target.brevoApiKey,
          fromEmail: target.brevoFromEmail,
          fromName: target.brevoFromName,
          toEmail: notifiedEmail,
          toName: notifiedContact || "Plantão",
          tenantName: turn.tenant_name,
          severity: triageLevel,
          summary: aiSummary || "Novo alerta de triagem registrado.",
          transport,
        });
        if (emailResult.ok) {
          emailDeliveryStatus = "sent";
        } else if (!emailResult.skipped) {
          emailDeliveryStatus = "failed";
          emailDeliveryError = emailResult.error;
        }
      }

      if (aiResult.kind === "answer") {
        senderType = "ai";
        replyText = aiResult.reply;
        nextStatus = "ai";
        handoffReason = null;
      } else {
        senderType = "system";
        replyText =
          aiResult.kind === "handoff" && aiResult.emergencyReply
            ? aiResult.emergencyReply
            : turn.handoff_message;
        nextStatus = "human";
        handoffReason = aiResult.reason;
        auditAction =
          aiResult.kind === "handoff" ? "whatsapp_ai_handoff" : "whatsapp_ai_unavailable";
      }
    }
  }

  const accessToken = turn.channel_access_token?.trim() || target.metaAccessToken?.trim() || "";
  let deliveryStatus: "sent" | "failed" = "failed";
  let providerMessageId: string | null = null;
  let deliveryAttempts = 0;
  let deliveryError: string | null = null;

  if (!accessToken) {
    deliveryError = "meta_access_token_unconfigured";
  } else {
    const sent = await sendWhatsAppText({
      phoneNumberId: turn.phone_number_id,
      accessToken,
      to: turn.sender_phone,
      body: replyText,
      apiVersion: target.metaApiVersion,
      transport,
    });
    deliveryAttempts = sent.attempts;
    if (sent.ok) {
      deliveryStatus = "sent";
      providerMessageId = sent.providerMessageId;
    } else {
      deliveryStatus = "failed";
      deliveryError = sent.error;
    }
  }

  try {
    const recorded = await callSupabaseRpc(
      origin,
      secretKey,
      "record_whatsapp_outbound_result",
      {
        p_tenant_id: turn.tenant_id,
        p_conversation_id: turn.conversation_id,
        p_reply_to_message_id: turn.inbound_message_id,
        p_sender_type: senderType,
        p_body: replyText,
        p_delivery_status: deliveryStatus,
        p_provider_message_id: providerMessageId,
        p_delivery_attempts: deliveryAttempts,
        p_delivery_error: deliveryError,
        p_next_status: nextStatus,
        p_handoff_reason: handoffReason,
        p_input_tokens: inputTokens,
        p_output_tokens: outputTokens,
        p_audit_action: auditAction,
        p_triage_level: triageLevel,
        p_ai_summary: aiSummary,
        p_create_alert: createAlert,
        p_notified_contact: notifiedContact,
        p_notified_email: notifiedEmail,
        p_email_delivery_status: emailDeliveryStatus,
        p_email_delivery_error: emailDeliveryError,
      },
      transport,
    );
    if (!recorded.ok) {
      console.error("whatsapp_record_outbound_failed", recorded.status);
    }
  } catch (error) {
    console.error(
      "whatsapp_record_outbound_error",
      error instanceof Error ? error.name : "unknown",
    );
  }
}

export async function receiveWebhook(
  request: Request,
  appSecret: string | undefined,
  target: SupabaseIngest,
  transport: typeof fetch = fetch,
): Promise<Response> {
  const origin = supabaseOrigin(target.url);
  if (!origin || !target.secretKey || !appSecret)
    return Response.json({ error: "channel_unavailable" }, { status: 503 });
  const body = await request.arrayBuffer();
  if (body.byteLength > 1024 * 1024) return new Response("too large", { status: 413 });
  if (!(await verifySignature(body, request.headers.get("x-hub-signature-256"), appSecret)))
    return new Response("forbidden", { status: 403 });
  let envelope: MetaEnvelope;
  try {
    envelope = JSON.parse(new TextDecoder().decode(body)) as MetaEnvelope;
  } catch {
    return new Response("invalid json", { status: 400 });
  }

  const pendingWork: Promise<void>[] = [];

  for (const message of extractMessages(envelope)) {
    if (message.kind !== "text" || !message.body?.trim()) continue;
    let prepared: PreparedTurnBase | PreparedOutboundTurn | null = null;
    try {
      const result = await callSupabaseRpc(
        origin,
        target.secretKey,
        "prepare_whatsapp_text_turn",
        {
          phone_number_id: message.providerNumberId,
          message_id: message.providerMessageId,
          sender_phone: message.customerRef,
          content: message.body,
        },
        transport,
      );
      if (!result.ok) return new Response("ingest unavailable", { status: 503 });
      prepared = (await result.json()) as PreparedTurnBase | PreparedOutboundTurn;
    } catch {
      return new Response("ingest unavailable", { status: 503 });
    }

    if (prepared && (prepared.action === "respond" || prepared.action === "handoff")) {
      const job = processPreparedTurn(
        origin,
        target.secretKey,
        prepared as PreparedOutboundTurn,
        message.body,
        target,
        transport,
      );
      if (target.waitUntil) {
        target.waitUntil(job);
      } else {
        pendingWork.push(job);
      }
    }
  }

  if (pendingWork.length > 0) {
    await Promise.all(pendingWork);
  }
  return new Response("ok");
}

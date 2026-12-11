export interface SendMetaTextInput {
  phoneNumberId: string;
  accessToken: string;
  to: string;
  body: string;
  apiVersion?: string;
  transport?: typeof fetch;
  maxAttempts?: number;
}

export type SendMetaTextResult =
  | { ok: true; providerMessageId: string | null; attempts: number }
  | { ok: false; status: number | null; error: string; attempts: number };

const defaultApiVersion = "v22.0";

function sanitizeVersion(value: string | undefined): string {
  const cleaned = value?.trim();
  if (cleaned && /^v\d{1,3}\.\d{1,2}$/.test(cleaned)) return cleaned;
  return defaultApiVersion;
}

function extractMetaError(payload: unknown, fallbackStatus: number): string {
  if (payload && typeof payload === "object" && "error" in payload) {
    const err = (payload as { error?: { message?: unknown; code?: unknown } }).error;
    if (err && typeof err === "object") {
      const code =
        typeof err.code === "number" || typeof err.code === "string" ? `[${err.code}] ` : "";
      const message = typeof err.message === "string" ? err.message.trim() : "";
      if (message) return `${code}${message}`.slice(0, 450);
    }
  }
  return `meta_http_${fallbackStatus}`;
}

export async function sendMetaWhatsAppText(input: SendMetaTextInput): Promise<SendMetaTextResult> {
  const phoneNumberId = input.phoneNumberId.trim();
  const accessToken = input.accessToken.trim();
  const to = input.to.trim();
  const textBody = input.body.trim().slice(0, 4096);

  if (!phoneNumberId || !accessToken || !/^\d{8,20}$/.test(to) || !textBody) {
    return { ok: false, status: null, error: "invalid_send_parameters", attempts: 0 };
  }

  const version = sanitizeVersion(input.apiVersion);
  const endpoint = `https://graph.facebook.com/${version}/${encodeURIComponent(phoneNumberId)}/messages`;
  const transport = input.transport ?? fetch;
  const maxAttempts = Math.min(Math.max(input.maxAttempts ?? 2, 1), 3);

  let lastStatus: number | null = null;
  let lastError = "meta_transport_error";

  for (let attempt = 1; attempt <= maxAttempts; attempt++) {
    try {
      const response = await transport(endpoint, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${accessToken}`,
        },
        body: JSON.stringify({
          messaging_product: "whatsapp",
          recipient_type: "individual",
          to,
          type: "text",
          text: {
            preview_url: false,
            body: textBody,
          },
        }),
        signal: AbortSignal.timeout(8000),
      });

      let parsed: unknown = null;
      try {
        parsed = await response.json();
      } catch {
        parsed = null;
      }

      if (response.ok) {
        const providerMessageId =
          parsed &&
          typeof parsed === "object" &&
          "messages" in parsed &&
          Array.isArray((parsed as { messages?: unknown[] }).messages) &&
          typeof (parsed as { messages: Array<{ id?: unknown }> }).messages[0]?.id === "string"
            ? (parsed as { messages: Array<{ id: string }> }).messages[0].id
            : null;
        return { ok: true, providerMessageId, attempts: attempt };
      }

      lastStatus = response.status;
      lastError = extractMetaError(parsed, response.status);
      if (response.status !== 429 && response.status < 500) {
        return { ok: false, status: lastStatus, error: lastError, attempts: attempt };
      }
    } catch (error) {
      lastStatus = null;
      lastError = error instanceof Error && error.name ? `network_${error.name}` : "network_error";
    }
  }

  return { ok: false, status: lastStatus, error: lastError.slice(0, 450), attempts: maxAttempts };
}

function supabaseServiceOrigin(value: string | undefined): string | null {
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
    ) {
      return null;
    }
    return url.origin;
  } catch {
    return null;
  }
}

function serviceHeaders(secretKey: string): Record<string, string> {
  const headers: Record<string, string> = {
    "content-type": "application/json",
    apikey: secretKey,
  };
  if (secretKey.split(".").length === 3) headers.authorization = `Bearer ${secretKey}`;
  return headers;
}

export async function deliverQueuedHumanReply(input: {
  tenantId: string;
  messageId: string;
  channelId: string | null;
  phoneNumberId: string | null;
  channelStatus: string | null;
  recipientPhone: string | null;
  body: string;
  supabaseUrl?: string;
  supabaseSecretKey?: string;
  metaAccessToken?: string;
  metaApiVersion?: string;
  transport?: typeof fetch;
}): Promise<"enviada" | "falha_envio" | "sem_canal"> {
  const transport = input.transport ?? fetch;
  const origin = supabaseServiceOrigin(input.supabaseUrl);
  const secretKey = input.supabaseSecretKey?.trim() ?? "";

  async function report(
    deliveryStatus: "sent" | "failed",
    providerMessageId: string | null,
    attempts: number,
    error: string | null,
  ) {
    if (!origin || !secretKey) return;
    try {
      await transport(`${origin}/rest/v1/rpc/complete_human_reply_delivery`, {
        method: "POST",
        headers: serviceHeaders(secretKey),
        body: JSON.stringify({
          p_tenant_id: input.tenantId,
          p_message_id: input.messageId,
          p_delivery_status: deliveryStatus,
          p_provider_message_id: providerMessageId,
          p_delivery_attempts: attempts,
          p_delivery_error: error,
        }),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      // Falha ao reportar status nao deve derrubar a acao no painel.
    }
  }

  if (
    !input.phoneNumberId ||
    !input.recipientPhone ||
    (input.channelStatus !== "testing" && input.channelStatus !== "active")
  ) {
    await report("failed", null, 0, "whatsapp_channel_not_active");
    return "sem_canal";
  }

  let channelToken = "";
  if (origin && secretKey && input.channelId) {
    try {
      const response = await transport(`${origin}/rest/v1/rpc/get_channel_access_token`, {
        method: "POST",
        headers: serviceHeaders(secretKey),
        body: JSON.stringify({
          p_tenant_id: input.tenantId,
          p_channel_id: input.channelId,
        }),
        signal: AbortSignal.timeout(6000),
      });
      if (response.ok) {
        const value: unknown = await response.json();
        if (typeof value === "string") channelToken = value.trim();
      }
    } catch {
      // Usa fallback global do ambiente se existir.
    }
  }

  const accessToken = channelToken || input.metaAccessToken?.trim() || "";
  if (!accessToken) {
    await report("failed", null, 0, "meta_access_token_unconfigured");
    return "sem_canal";
  }

  const sent = await sendMetaWhatsAppText({
    phoneNumberId: input.phoneNumberId,
    accessToken,
    to: input.recipientPhone,
    body: input.body,
    apiVersion: input.metaApiVersion,
    transport,
  });

  if (sent.ok) {
    await report("sent", sent.providerMessageId, sent.attempts, null);
    return "enviada";
  }

  await report("failed", null, sent.attempts, sent.error);
  return "falha_envio";
}

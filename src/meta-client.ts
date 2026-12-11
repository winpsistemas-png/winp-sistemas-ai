export interface SendWhatsAppTextInput {
  phoneNumberId: string;
  accessToken: string;
  to: string;
  body: string;
  apiVersion?: string;
  transport?: typeof fetch;
  maxAttempts?: number;
}

export type SendWhatsAppTextResult =
  | { ok: true; providerMessageId: string | null; attempts: number }
  | { ok: false; status: number | null; error: string; attempts: number };

const defaultApiVersion = "v22.0";

function sanitizeVersion(value: string | undefined): string {
  const cleaned = value?.trim();
  if (cleaned && /^v\d{1,3}\.\d{1,2}$/.test(cleaned)) return cleaned;
  return defaultApiVersion;
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status >= 500;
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

export async function sendWhatsAppText(
  input: SendWhatsAppTextInput,
): Promise<SendWhatsAppTextResult> {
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
      if (!isRetryableStatus(response.status)) {
        return { ok: false, status: lastStatus, error: lastError, attempts: attempt };
      }
    } catch (error) {
      lastStatus = null;
      lastError = error instanceof Error && error.name ? `network_${error.name}` : "network_error";
    }
  }

  return { ok: false, status: lastStatus, error: lastError.slice(0, 450), attempts: maxAttempts };
}

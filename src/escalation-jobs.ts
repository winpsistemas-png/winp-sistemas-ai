import { sendBrevoAlertEmail } from "./brevo-client.ts";

export interface EscalationJobEnv {
  supabaseUrl?: string;
  supabaseSecretKey?: string;
  brevoApiKey?: string;
  brevoFromEmail?: string;
  brevoFromName?: string;
}

interface DueAlertEscalation {
  alert_id: string;
  tenant_id: string;
  tenant_name: string;
  conversation_id: string;
  severity: "moderate" | "urgent" | "emergency";
  summary: string;
  primary_contact_name: string;
  secondary_contact_name: string;
  secondary_contact_email: string;
  secondary_contact_phone: string;
}

export interface EscalationJobResult {
  ok: boolean;
  claimed: number;
  sent: number;
  failed: number;
  skipped?: string;
}

function equalText(a: string, b: string): boolean {
  const encoder = new TextEncoder();
  const left = encoder.encode(a);
  const right = encoder.encode(b);
  if (left.length !== right.length) return false;
  let diff = 0;
  for (let i = 0; i < left.length; i++) diff |= left[i] ^ right[i];
  return diff === 0;
}

export function verifyCronAuth(header: string | null, secret: string | undefined): boolean {
  if (!secret?.trim() || !header) return false;
  return equalText(header, `Bearer ${secret.trim()}`);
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
    ) {
      return null;
    }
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

export async function runAlertEscalationJob(
  env: EscalationJobEnv,
  transport: typeof fetch = fetch,
): Promise<EscalationJobResult> {
  const origin = supabaseOrigin(env.supabaseUrl);
  const secretKey = env.supabaseSecretKey?.trim();
  if (!origin || !secretKey) {
    return { ok: false, claimed: 0, sent: 0, failed: 0, skipped: "supabase_unconfigured" };
  }

  let dueAlerts: DueAlertEscalation[] = [];
  try {
    const claimRes = await transport(`${origin}/rest/v1/rpc/claim_due_alert_escalations`, {
      method: "POST",
      headers: supabaseHeaders(secretKey),
      body: JSON.stringify({ p_limit: 10 }),
      signal: AbortSignal.timeout(8000),
    });
    if (!claimRes.ok) {
      return {
        ok: false,
        claimed: 0,
        sent: 0,
        failed: 0,
        skipped: `claim_http_${claimRes.status}`,
      };
    }
    const parsed: unknown = await claimRes.json();
    dueAlerts = Array.isArray(parsed) ? (parsed as DueAlertEscalation[]) : [];
  } catch {
    return { ok: false, claimed: 0, sent: 0, failed: 0, skipped: "claim_transport_error" };
  }

  let sent = 0;
  let failed = 0;

  for (const alert of dueAlerts) {
    const delivery = await sendBrevoAlertEmail({
      apiKey: env.brevoApiKey,
      fromEmail: env.brevoFromEmail,
      fromName: env.brevoFromName,
      toEmail: alert.secondary_contact_email,
      toName: alert.secondary_contact_name || "Plantão Secundário",
      tenantName: alert.tenant_name,
      severity: alert.severity,
      summary: alert.summary,
      isEscalation: true,
      transport,
    });

    const finalStatus = delivery.ok ? "escalated" : "failed";
    if (delivery.ok) sent++;
    else failed++;

    try {
      await transport(`${origin}/rest/v1/rpc/complete_alert_escalation_delivery`, {
        method: "POST",
        headers: supabaseHeaders(secretKey),
        body: JSON.stringify({
          p_tenant_id: alert.tenant_id,
          p_alert_id: alert.alert_id,
          p_status: finalStatus,
          p_error: delivery.ok ? null : delivery.error,
        }),
        signal: AbortSignal.timeout(8000),
      });
    } catch {
      console.error("escalation_complete_error", alert.alert_id);
    }
  }

  return { ok: true, claimed: dueAlerts.length, sent, failed };
}

export interface SendBrevoAlertInput {
  apiKey?: string;
  fromEmail?: string;
  fromName?: string;
  toEmail: string;
  toName?: string;
  tenantName: string;
  severity: "moderate" | "urgent" | "emergency";
  summary: string;
  isEscalation?: boolean;
  transport?: typeof fetch;
}

export type SendBrevoAlertResult =
  { ok: true; messageId: string | null } | { ok: false; skipped?: boolean; error: string };

const severityText: Record<SendBrevoAlertInput["severity"], string> = {
  moderate: "MODERADO (Revisão profissional)",
  urgent: "URGENTE (Ação rápida necessária)",
  emergency: "EMERGÊNCIA EXTREMA (Prioridade máxima)",
};

function isValidEmail(value: string | undefined): value is string {
  if (!value) return false;
  const trimmed = value.trim();
  return trimmed.length >= 5 && trimmed.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
}

export async function sendBrevoAlertEmail(
  input: SendBrevoAlertInput,
): Promise<SendBrevoAlertResult> {
  const apiKey = input.apiKey?.trim();
  const fromEmail = input.fromEmail?.trim();
  const toEmail = input.toEmail.trim();

  if (!apiKey || !isValidEmail(fromEmail)) {
    return { ok: false, skipped: true, error: "brevo_unconfigured" };
  }
  if (!isValidEmail(toEmail)) {
    return { ok: false, skipped: true, error: "recipient_email_missing" };
  }

  const prefix = input.isEscalation ? "[ESCALONAMENTO DE PLANTÃO] " : "[ALERTA DE PLANTÃO] ";
  const subject = `${prefix}${severityText[input.severity]} — ${input.tenantName.slice(0, 80)}`;
  const bodyLines = [
    `Empresa: ${input.tenantName}`,
    `Nível: ${severityText[input.severity]}`,
    input.isEscalation
      ? "Motivo: O plantonista principal não confirmou o recebimento dentro do prazo configurado. Você está sendo acionado como contato secundário."
      : "Um novo atendimento requer atenção da equipe de plantão.",
    "",
    `Resumo: ${input.summary.trim().slice(0, 600)}`,
    "",
    "Acesse a Central de Atendimento na Winp Sistemas AI e clique em 'Confirmar recebimento' para registrar que assumiu o caso.",
  ];

  const transport = input.transport ?? fetch;
  let lastError = "brevo_transport_error";

  for (let attempt = 1; attempt <= 2; attempt++) {
    try {
      const response = await transport("https://api.brevo.com/v3/smtp/email", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "api-key": apiKey,
        },
        body: JSON.stringify({
          sender: {
            email: fromEmail,
            name: (input.fromName?.trim() || "Winp Sistemas AI").slice(0, 80),
          },
          to: [
            {
              email: toEmail,
              name: (input.toName?.trim() || "Plantão").slice(0, 120),
            },
          ],
          subject,
          textContent: bodyLines.join("\n"),
        }),
        signal: AbortSignal.timeout(8000),
      });

      if (response.ok) {
        let messageId: string | null = null;
        try {
          const payload = (await response.json()) as { messageId?: unknown };
          if (typeof payload?.messageId === "string") messageId = payload.messageId;
        } catch {
          messageId = null;
        }
        return { ok: true, messageId };
      }

      lastError = `brevo_http_${response.status}`;
      if (response.status !== 429 && response.status < 500) {
        return { ok: false, error: lastError };
      }
    } catch (error) {
      lastError = error instanceof Error && error.name ? `brevo_${error.name}` : "brevo_error";
    }
  }

  return { ok: false, error: lastError };
}

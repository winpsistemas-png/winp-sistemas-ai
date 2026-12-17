import assert from "node:assert/strict";
import test from "node:test";
import { sendBrevoAlertEmail } from "../src/brevo-client.ts";
import { runAlertEscalationJob, verifyCronAuth } from "../src/escalation-jobs.ts";

test("verifyCronAuth valida Bearer token em tempo constante", () => {
  assert.equal(verifyCronAuth("Bearer segredo-123", "segredo-123"), true);
  assert.equal(verifyCronAuth("Bearer errado", "segredo-123"), false);
  assert.equal(verifyCronAuth(null, "segredo-123"), false);
  assert.equal(verifyCronAuth("Bearer segredo-123", ""), false);
});

test("sendBrevoAlertEmail pula silenciosamente quando Brevo não está configurado", async () => {
  const result = await sendBrevoAlertEmail({
    apiKey: "",
    fromEmail: "",
    toEmail: "plantao@winp.example",
    tenantName: "Winp",
    severity: "urgent",
    summary: "Teste sem chave",
  });
  assert.equal(result.ok, false);
  assert.equal(result.skipped, true);
});

test("sendBrevoAlertEmail envia alerta via API HTTPS Brevo e retorna messageId", async () => {
  let calledUrl = "";
  let sentBody = null;
  const result = await sendBrevoAlertEmail({
    apiKey: "xkeysib-test",
    fromEmail: "alertas@winp.com.br",
    toEmail: "plantao@winp.example",
    toName: "Dr. Plantão",
    tenantName: "Clínica Vida",
    severity: "emergency",
    summary: "Emergência relatada",
    transport: async (url, init) => {
      calledUrl = String(url);
      sentBody = JSON.parse(String(init?.body ?? "{}"));
      return new Response(JSON.stringify({ messageId: "<msg-01@brevo>" }), { status: 201 });
    },
  });

  assert.equal(result.ok, true);
  assert.equal(result.messageId, "<msg-01@brevo>");
  assert.equal(calledUrl, "https://api.brevo.com/v3/smtp/email");
  assert.match(sentBody.subject, /EMERGÊNCIA EXTREMA/);
});

test("runAlertEscalationJob reivindica alertas vencidos, envia ao secundário e conclui entrega", async () => {
  const calls = [];
  const result = await runAlertEscalationJob(
    {
      supabaseUrl: "https://demo.supabase.co",
      supabaseSecretKey: "service-role-key",
      brevoApiKey: "xkeysib-test",
      brevoFromEmail: "alertas@winp.com.br",
    },
    async (url, init) => {
      const target = String(url);
      calls.push(target);
      if (target.endsWith("/rest/v1/rpc/claim_due_alert_escalations")) {
        return new Response(
          JSON.stringify([
            {
              alert_id: "00000000-0000-0000-0000-000000000099",
              tenant_id: "10000000-0000-0000-0000-000000000001",
              tenant_name: "Clínica Vida",
              conversation_id: "00000000-0000-0000-0000-000000000088",
              severity: "urgent",
              summary: "Sem confirmação do principal",
              primary_contact_name: "Plantão 1",
              secondary_contact_name: "Plantão 2",
              secondary_contact_email: "secundario@winp.example",
              secondary_contact_phone: "5562999998888",
            },
          ]),
          { status: 200 },
        );
      }
      if (target === "https://api.brevo.com/v3/smtp/email") {
        const body = JSON.parse(String(init?.body ?? "{}"));
        assert.match(body.subject, /ESCALONAMENTO DE PLANTÃO/);
        return new Response(JSON.stringify({ messageId: "<esc-01@brevo>" }), { status: 201 });
      }
      if (target.endsWith("/rest/v1/rpc/complete_alert_escalation_delivery")) {
        const body = JSON.parse(String(init?.body ?? "{}"));
        assert.equal(body.p_status, "escalated");
        return new Response("true", { status: 200 });
      }
      throw new Error("Unexpected URL: " + target);
    },
  );

  assert.deepEqual(result, { ok: true, claimed: 1, sent: 1, failed: 0 });
  assert.equal(calls.length, 3);
});

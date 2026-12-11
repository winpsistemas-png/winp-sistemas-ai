import test from "node:test";
import assert from "node:assert/strict";
import {
  extractMessages,
  verifyChallenge,
  verifySignature,
  receiveWebhook,
} from "../src/webhook.ts";

async function signPayload(content, secret) {
  const key = await crypto.subtle.importKey(
    "raw",
    new TextEncoder().encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const raw = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(content));
  return `sha256=${Buffer.from(raw).toString("hex")}`;
}

async function signedWebhookRequest(payload, secret) {
  const content = JSON.stringify(payload);
  const signature = await signPayload(content, secret);
  return new Request("https://example.com/webhook", {
    method: "POST",
    headers: { "x-hub-signature-256": signature },
    body: content,
  });
}

function textEnvelope(phoneNumberId, messageId, from, body) {
  return {
    entry: [
      {
        changes: [
          {
            value: {
              metadata: { phone_number_id: phoneNumberId },
              messages: [{ id: messageId, from, type: "text", text: { body } }],
            },
          },
        ],
      },
    ],
  };
}

function openAiDecision(decision, reply, reason, tokens = { input: 120, output: 35 }) {
  return Response.json({
    status: "completed",
    usage: { input_tokens: tokens.input, output_tokens: tokens.output },
    output: [
      {
        type: "message",
        role: "assistant",
        status: "completed",
        content: [{ type: "output_text", text: JSON.stringify({ decision, reply, reason }) }],
      },
    ],
  });
}

test("extrai apenas mensagens com número e remetente válidos", () => {
  const messages = extractMessages({
    entry: [
      {
        changes: [
          {
            value: {
              metadata: { phone_number_id: "numero-empresa" },
              messages: [
                { id: "wamid.1", from: "5562999999999", type: "text", text: { body: "Olá" } },
                { id: "wamid.2", from: "5562999999999", type: "audio", audio: { id: "mid.2" } },
                { id: "sem-remetente", type: "text", text: { body: "ignorar" } },
              ],
            },
          },
        ],
      },
    ],
  });
  assert.equal(messages.length, 2);
  assert.deepEqual(
    messages.map(({ kind, body, mediaRef }) => ({ kind, body, mediaRef })),
    [
      { kind: "text", body: "Olá", mediaRef: null },
      { kind: "audio", body: null, mediaRef: "mid.2" },
    ],
  );
});

test("verificação de webhook exige token configurado e correspondente", () => {
  const url = new URL(
    "https://example.com/webhook?hub.mode=subscribe&hub.verify_token=correto&hub.challenge=desafio",
  );
  assert.equal(verifyChallenge(url, undefined).status, 503);
  assert.equal(verifyChallenge(url, "errado").status, 403);
  assert.equal(verifyChallenge(url, "correto").status, 200);
});

test("assinatura Meta HMAC autentica o corpo exato", async () => {
  const secret = "segredo-de-teste";
  const body = new TextEncoder().encode('{"entry":[]}');
  const signature = await signPayload('{"entry":[]}', secret);
  assert.equal(await verifySignature(body.buffer, signature, secret), true);
  assert.equal(
    await verifySignature(new TextEncoder().encode('{"entry":[1]}').buffer, signature, secret),
    false,
  );
  assert.equal(await verifySignature(body.buffer, null, secret), false);
  assert.equal(await verifySignature(body.buffer, signature, undefined), false);
});

test("webhook permanece indisponível sem banco e segredo", async () => {
  const request = new Request("https://example.com/webhook", { method: "POST", body: "{}" });
  const response = await receiveWebhook(request, undefined, {});
  assert.equal(response.status, 503);
});

test("executa fluxo completo: ingestão, OpenAI com contexto da empresa, envio Meta e registro", async () => {
  const secret = "meta-secret-local";
  const request = await signedWebhookRequest(
    textEnvelope("123456", "wamid.in.1", "5562999999999", "Qual o horário de atendimento?"),
    secret,
  );
  const calls = [];
  const response = await receiveWebhook(
    request,
    secret,
    {
      url: "https://example.supabase.co/",
      secretKey: "sb_secret_local-test-key",
      openaiApiKey: "fake-openai-key",
      openaiModel: "gpt-5.4-mini",
      metaAccessToken: "fake-meta-token",
    },
    async (url, init) => {
      const body = JSON.parse(init.body);
      calls.push({ url, headers: init.headers, body });

      if (url === "https://example.supabase.co/rest/v1/rpc/prepare_whatsapp_text_turn") {
        assert.equal(init.headers.apikey, "sb_secret_local-test-key");
        assert.equal(init.headers.authorization, undefined);
        return Response.json({
          action: "respond",
          tenant_id: "10000000-0000-0000-0000-000000000001",
          tenant_name: "Winp",
          channel_id: "20000000-0000-0000-0000-000000000001",
          conversation_id: "30000000-0000-0000-0000-000000000001",
          inbound_message_id: "40000000-0000-0000-0000-000000000001",
          phone_number_id: "123456",
          sender_phone: "5562999999999",
          handoff_message: "Encaminhando para nossa equipe.",
          agent: {
            id: "50000000-0000-0000-0000-000000000001",
            name: "Assistente Winp",
            tone: "Objetivo",
            instructions: "Responda com base confirmada.",
            rules: "Não invente preços.",
          },
          knowledge: [
            {
              kind: "faq",
              title: "Horário",
              body: "Segunda a sexta, 8h às 18h.",
              price_cents: null,
            },
          ],
          history: [],
        });
      }

      if (url === "https://api.openai.com/v1/responses") {
        assert.equal(init.headers.authorization, "Bearer fake-openai-key");
        assert.equal(body.store, false);
        const promptInput = JSON.parse(body.input);
        assert.equal(promptInput.empresa, "Winp");
        assert.equal(promptInput.base_conhecimento[0].titulo, "Horário");
        return openAiDecision(
          "answer",
          "Atendemos de segunda a sexta, das 8h às 18h.",
          "faq_match",
          {
            input: 150,
            output: 24,
          },
        );
      }

      if (url === "https://graph.facebook.com/v22.0/123456/messages") {
        assert.equal(init.headers.authorization, "Bearer fake-meta-token");
        assert.equal(body.to, "5562999999999");
        assert.equal(body.text.body, "Atendemos de segunda a sexta, das 8h às 18h.");
        return Response.json({ messages: [{ id: "wamid.out.1" }] });
      }

      if (url === "https://example.supabase.co/rest/v1/rpc/record_whatsapp_outbound_result") {
        return Response.json("60000000-0000-0000-0000-000000000001");
      }

      throw new Error(`Unexpected URL: ${url}`);
    },
  );

  assert.equal(response.status, 200);
  assert.equal(await response.text(), "ok");
  assert.equal(calls.length, 4);
  const recorded = calls[3].body;
  assert.equal(recorded.p_sender_type, "ai");
  assert.equal(recorded.p_delivery_status, "sent");
  assert.equal(recorded.p_provider_message_id, "wamid.out.1");
  assert.equal(recorded.p_next_status, "ai");
  assert.equal(recorded.p_input_tokens, 150);
  assert.equal(recorded.p_output_tokens, 24);
});

test("ignora mensagem duplicada ou conversa em atendimento humano sem chamar IA ou Meta", async () => {
  const secret = "meta-secret-local";
  for (const action of ["duplicate", "human_only"]) {
    const request = await signedWebhookRequest(
      textEnvelope("123456", `wamid.${action}`, "5562999999999", "Oi"),
      secret,
    );
    let calls = 0;
    const response = await receiveWebhook(
      request,
      secret,
      {
        url: "https://example.supabase.co/",
        secretKey: "sb_secret_local-test-key",
        openaiApiKey: "fake-openai-key",
        metaAccessToken: "fake-meta-token",
      },
      async (url) => {
        calls++;
        assert.equal(url, "https://example.supabase.co/rest/v1/rpc/prepare_whatsapp_text_turn");
        return Response.json({ action });
      },
    );
    assert.equal(response.status, 200);
    assert.equal(calls, 1);
  }
});

test("falha na OpenAI escala para humano e falha transitória da Meta tenta novamente", async () => {
  const secret = "meta-secret-local";
  const request = await signedWebhookRequest(
    textEnvelope("123456", "wamid.in.2", "5562999999999", "Quero proposta personalizada"),
    secret,
  );
  let metaCalls = 0;
  let recordedPayload = null;

  const response = await receiveWebhook(
    request,
    secret,
    {
      url: "https://example.supabase.co/",
      secretKey: "sb_secret_local-test-key",
      openaiApiKey: "fake-openai-key",
      metaAccessToken: "fake-meta-token",
    },
    async (url, init) => {
      if (url.endsWith("/prepare_whatsapp_text_turn")) {
        return Response.json({
          action: "respond",
          tenant_id: "10000000-0000-0000-0000-000000000001",
          tenant_name: "Winp",
          channel_id: "20000000-0000-0000-0000-000000000001",
          conversation_id: "30000000-0000-0000-0000-000000000001",
          inbound_message_id: "40000000-0000-0000-0000-000000000002",
          phone_number_id: "123456",
          sender_phone: "5562999999999",
          handoff_message: "Vou encaminhar para nossa equipe humana.",
          agent: {
            id: "50000000-0000-0000-0000-000000000001",
            name: "Assistente Winp",
            tone: "Objetivo",
            instructions: "",
            rules: "",
          },
          knowledge: [],
          history: [],
        });
      }
      if (url === "https://api.openai.com/v1/responses") {
        return new Response("upstream error", { status: 503 });
      }
      if (url === "https://graph.facebook.com/v22.0/123456/messages") {
        metaCalls++;
        if (metaCalls === 1) return new Response("temporary", { status: 502 });
        return Response.json({ messages: [{ id: "wamid.out.retry" }] });
      }
      if (url.endsWith("/record_whatsapp_outbound_result")) {
        recordedPayload = JSON.parse(init.body);
        return Response.json("60000000-0000-0000-0000-000000000002");
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
  );

  assert.equal(response.status, 200);
  assert.equal(metaCalls, 2);
  assert.equal(recordedPayload.p_sender_type, "system");
  assert.equal(recordedPayload.p_body, "Vou encaminhar para nossa equipe humana.");
  assert.equal(recordedPayload.p_next_status, "human");
  assert.equal(recordedPayload.p_delivery_status, "sent");
  assert.equal(recordedPayload.p_delivery_attempts, 2);
  assert.equal(recordedPayload.p_audit_action, "whatsapp_ai_unavailable");
});

test("registra falha de envio quando token Meta está ausente ou Meta rejeita com 400 sem retry", async () => {
  const secret = "meta-secret-local";
  const request = await signedWebhookRequest(
    textEnvelope("123456", "wamid.in.3", "5562999999999", "Oi"),
    secret,
  );
  let metaCalls = 0;
  let recordedPayload = null;

  const response = await receiveWebhook(
    request,
    secret,
    {
      url: "https://example.supabase.co/",
      secretKey: "sb_secret_local-test-key",
      metaAccessToken: "fake-meta-token",
    },
    async (url, init) => {
      if (url.endsWith("/prepare_whatsapp_text_turn")) {
        return Response.json({
          action: "handoff",
          reason: "no_active_agent",
          tenant_id: "10000000-0000-0000-0000-000000000001",
          tenant_name: "Winp",
          channel_id: "20000000-0000-0000-0000-000000000001",
          conversation_id: "30000000-0000-0000-0000-000000000001",
          inbound_message_id: "40000000-0000-0000-0000-000000000003",
          phone_number_id: "123456",
          sender_phone: "5562999999999",
          handoff_message: "Encaminhando para a equipe.",
        });
      }
      if (url === "https://graph.facebook.com/v22.0/123456/messages") {
        metaCalls++;
        return Response.json(
          { error: { code: 131030, message: "Recipient phone number not in allowed list" } },
          { status: 400 },
        );
      }
      if (url.endsWith("/record_whatsapp_outbound_result")) {
        recordedPayload = JSON.parse(init.body);
        return Response.json("60000000-0000-0000-0000-000000000003");
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
  );

  assert.equal(response.status, 200);
  assert.equal(metaCalls, 1);
  assert.equal(recordedPayload.p_delivery_status, "failed");
  assert.equal(recordedPayload.p_delivery_attempts, 1);
  assert.match(recordedPayload.p_delivery_error, /131030/);
  assert.equal(recordedPayload.p_audit_action, "whatsapp_auto_handoff_no_active_agent");
});

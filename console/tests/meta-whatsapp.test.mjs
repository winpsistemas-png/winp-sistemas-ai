import assert from "node:assert/strict";
import { test } from "node:test";
import { deliverQueuedHumanReply, sendMetaWhatsAppText } from "../lib/meta-whatsapp.ts";

test("sendMetaWhatsAppText envia mensagem oficial e faz retry apenas em falhas transitórias", async () => {
  let attempts = 0;
  const result = await sendMetaWhatsAppText({
    phoneNumberId: "998877",
    accessToken: "fake-token",
    to: "5562993338686",
    body: "Olá, equipe Winp por aqui!",
    transport: async (url, init) => {
      attempts++;
      assert.equal(url, "https://graph.facebook.com/v22.0/998877/messages");
      assert.equal(init.headers.authorization, "Bearer fake-token");
      if (attempts === 1) return new Response("rate limit", { status: 429 });
      return Response.json({ messages: [{ id: "wamid.human.1" }] });
    },
  });
  assert.deepEqual(result, { ok: true, providerMessageId: "wamid.human.1", attempts: 2 });
});

test("deliverQueuedHumanReply reporta sem_canal sem fingir envio quando token não está configurado", async () => {
  let completedPayload = null;
  const status = await deliverQueuedHumanReply({
    tenantId: "10000000-0000-0000-0000-000000000001",
    messageId: "20000000-0000-0000-0000-000000000001",
    channelId: "30000000-0000-0000-0000-000000000001",
    phoneNumberId: "998877",
    channelStatus: "testing",
    recipientPhone: "5562993338686",
    body: "Teste humano",
    supabaseUrl: "https://example.supabase.co/",
    supabaseSecretKey: "sb_secret_local-test",
    transport: async (url, init) => {
      if (url.endsWith("/get_channel_access_token")) return Response.json(null);
      if (url.endsWith("/complete_human_reply_delivery")) {
        completedPayload = JSON.parse(init.body);
        return Response.json(true);
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
  });

  assert.equal(status, "sem_canal");
  assert.equal(completedPayload.p_delivery_status, "failed");
  assert.equal(completedPayload.p_delivery_error, "meta_access_token_unconfigured");
});

test("deliverQueuedHumanReply usa token do canal e conclui status sent", async () => {
  let completedPayload = null;
  const status = await deliverQueuedHumanReply({
    tenantId: "10000000-0000-0000-0000-000000000001",
    messageId: "20000000-0000-0000-0000-000000000002",
    channelId: "30000000-0000-0000-0000-000000000001",
    phoneNumberId: "998877",
    channelStatus: "active",
    recipientPhone: "5562993338686",
    body: "Podemos continuar seu atendimento.",
    supabaseUrl: "https://example.supabase.co/",
    supabaseSecretKey: "sb_secret_local-test",
    transport: async (url, init) => {
      if (url.endsWith("/get_channel_access_token")) return Response.json("tenant-specific-token");
      if (url === "https://graph.facebook.com/v22.0/998877/messages") {
        assert.equal(init.headers.authorization, "Bearer tenant-specific-token");
        return Response.json({ messages: [{ id: "wamid.human.2" }] });
      }
      if (url.endsWith("/complete_human_reply_delivery")) {
        completedPayload = JSON.parse(init.body);
        return Response.json(true);
      }
      throw new Error(`Unexpected URL: ${url}`);
    },
  });

  assert.equal(status, "enviada");
  assert.equal(completedPayload.p_delivery_status, "sent");
  assert.equal(completedPayload.p_provider_message_id, "wamid.human.2");
  assert.equal(completedPayload.p_delivery_error, null);
});

import assert from "node:assert/strict";
import test from "node:test";
import { runBrainAssistant } from "../lib/brain-ai.ts";

function fakeOpenAiResponse(payload) {
  return new Response(
    JSON.stringify({
      status: "completed",
      output: [
        {
          type: "message",
          role: "assistant",
          status: "completed",
          content: [{ type: "output_text", text: JSON.stringify(payload) }],
        },
      ],
    }),
    { status: 200, headers: { "content-type": "application/json" } },
  );
}

test("retorna fallback seguro quando OPENAI_API_KEY está ausente", async () => {
  const result = await runBrainAssistant({
    apiKey: "",
    prompt: "Qual o saldo?",
    snapshot: {
      tenantName: "Winp",
      segmentSlug: "oficina",
      activeModules: ["financeiro"],
    },
  });
  assert.equal(result.kind, "unavailable");
  assert.equal(result.reason, "openai_unconfigured");
});

test("aceita proposta estruturada apenas para módulo ativo na sala", async () => {
  const result = await runBrainAssistant({
    apiKey: "test-key",
    prompt: "Cadastre Filtro de Óleo por R$ 45,00",
    snapshot: {
      tenantName: "Oficina Central",
      segmentSlug: "oficina",
      activeModules: ["estoque", "financeiro"],
    },
    transport: async () =>
      fakeOpenAiResponse({
        reply: "Preparei a proposta de cadastro do produto para sua confirmação.",
        action_kind: "product",
        action_summary: "Cadastrar Filtro de Óleo (FIL-01)",
        action_payload_json: JSON.stringify({
          name: "Filtro de Óleo",
          sku: "FIL-01",
          price_cents: 4500,
          stock: 10,
          min_stock: 2,
        }),
      }),
  });

  assert.equal(result.kind, "ok");
  assert.equal(result.proposal?.kind, "product");
  assert.equal(result.proposal?.payload.price_cents, 4500);
});

test("descarta proposta da IA quando o módulo correspondente não está ativo na sala", async () => {
  const result = await runBrainAssistant({
    apiKey: "test-key",
    prompt: "Crie um post no Instagram",
    snapshot: {
      tenantName: "Clínica Alpha",
      segmentSlug: "saude",
      activeModules: ["atendimento", "financeiro"],
    },
    transport: async () =>
      fakeOpenAiResponse({
        reply: "Preparei um rascunho para o Instagram.",
        action_kind: "content",
        action_summary: "Post Instagram",
        action_payload_json: JSON.stringify({
          channel: "Instagram",
          title: "Dica de saúde",
          body: "Cuide da sua saúde.",
        }),
      }),
  });

  assert.equal(result.kind, "ok");
  assert.equal(result.proposal, null);
});

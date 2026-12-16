import assert from "node:assert/strict";
import test from "node:test";
import { findProhibitedTerm, generateWhatsAppReply } from "../src/whatsapp-ai.ts";

function fakeAi(payload) {
  return new Response(
    JSON.stringify({
      status: "completed",
      usage: { input_tokens: 100, output_tokens: 40 },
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

test("findProhibitedTerm detecta termos proibidos ignorando acentos e caixa", () => {
  assert.equal(
    findProhibitedTerm("Você pode tomar Ibuprofeno agora.", ["diagnostico", "ibuprofeno"]),
    "ibuprofeno",
  );
  assert.equal(findProhibitedTerm("Podemos agendar sua avaliação.", ["diagnostico"]), null);
});

test("bloqueia resposta da IA que contenha termo proibido do protocolo e força handoff", async () => {
  const result = await generateWhatsAppReply({
    apiKey: "test-key",
    model: "gpt-5.4-mini",
    tenantName: "Clínica Vida",
    agent: { id: "a1", name: "Ana", tone: "Cordial", instructions: "", rules: "" },
    knowledge: [],
    history: [],
    customerMessage: "Meu dente está inflamado, o que devo tomar?",
    protocol: {
      segment_slug: "saude",
      prohibited_terms: ["antibiotico", "ibuprofeno"],
    },
    transport: async () =>
      fakeAi({
        decision: "answer",
        severity: "moderate",
        reply: "Tome um antibiótico para aliviar.",
        summary: "Paciente relata inflamação dentária.",
        reason: "ok",
      }),
  });

  assert.equal(result.kind, "handoff");
  assert.match(result.reason, /blocked_prohibited_term/);
  assert.equal(result.severity, "moderate");
});

test("em emergência extrema devolve orientação imediata sem aguardar humano", async () => {
  const result = await generateWhatsAppReply({
    apiKey: "test-key",
    model: "gpt-5.4-mini",
    tenantName: "Clínica Vida",
    agent: { id: "a1", name: "Ana", tone: "Cordial", instructions: "", rules: "" },
    knowledge: [],
    history: [],
    customerMessage: "Meu rosto inchou muito e não consigo engolir",
    protocol: {
      segment_slug: "saude",
      emergency_service_name: "SAMU 192",
      emergency_service_phone: "192",
      prohibited_terms: ["ibuprofeno"],
    },
    transport: async () =>
      fakeAi({
        decision: "handoff",
        severity: "emergency",
        reply: "",
        summary: "Inchaço facial grave com dificuldade para engolir.",
        reason: "emergencia_vias_aereas",
      }),
  });

  assert.equal(result.kind, "handoff");
  assert.equal(result.severity, "emergency");
  assert.ok(result.emergencyReply);
  assert.match(result.emergencyReply, /SAMU 192/);
});

import assert from "node:assert/strict";
import { test } from "node:test";
import { generateTextResponse, handoffText, outputTokenLimit } from "../lib/text-response.ts";

const base = {
  key: "fake-key-only-for-local-test",
  model: "configured-model",
  question: "Quanto custa o kit fictício da LUCOF?",
  agent: { tone: "Profissional", instructions: "I".repeat(2000), rules: "Não invente valores." },
  source: { title: "Kit demonstração LUCOF", content: "R$ 49,90\nPreço fictício para teste." },
  history: ["descartar", "A", "B".repeat(750), "C"],
};

function completed(decision) {
  return Response.json({
    status: "completed",
    output: [
      {
        type: "message",
        role: "assistant",
        status: "completed",
        content: [{ type: "output_text", text: JSON.stringify(decision) }],
      },
    ],
  });
}

test("sends only the selected source and bounded history, then renders verified facts", async () => {
  const result = await generateTextResponse({
    ...base,
    transport: async (url, req) => {
      assert.equal(url, "https://api.openai.com/v1/responses");
      assert.equal(req.headers.Authorization, "Bearer fake-key-only-for-local-test");
      assert.ok(req.signal instanceof AbortSignal);
      const payload = JSON.parse(req.body);
      const data = JSON.parse(payload.input);
      assert.equal(payload.model, "configured-model");
      assert.equal(payload.store, false);
      assert.equal(payload.max_output_tokens, outputTokenLimit);
      assert.equal(data.agent.instructions.length, 1000);
      assert.deepEqual(data.history, ["A", "B".repeat(600), "C"]);
      assert.deepEqual(data.source, base.source);
      return completed({ decision: "answer", opening: "confirm", inventedPrice: "R$ 99,90" });
    },
  });
  assert.deepEqual(result, { kind: "answer", text: "Claro. " + base.source.content });
});

test("model can explicitly defer when the source does not answer", async () => {
  const result = await generateTextResponse({
    ...base,
    transport: async () => completed({ decision: "handoff", opening: "direct" }),
  });
  assert.deepEqual(result, { kind: "handoff", text: handoffText });
});

test("invalid, incomplete, refused and unavailable responses fall back without a retry", async () => {
  for (const simulate of [
    () => Response.json({ status: "incomplete", output: [] }),
    () =>
      Response.json({
        status: "completed",
        output: [
          {
            type: "message",
            role: "assistant",
            status: "completed",
            content: [{ type: "refusal" }],
          },
        ],
      }),
    () => completed({ decision: "answer", opening: "Texto inventado" }),
    () => new Response("rate limited", { status: 429 }),
    () => {
      throw new DOMException("provider did not respond", "TimeoutError");
    },
  ]) {
    let attempts = 0;
    const result = await generateTextResponse({
      ...base,
      transport: async () => {
        attempts += 1;
        return simulate();
      },
    });
    assert.equal(attempts, 1);
    assert.deepEqual(result, { kind: "unavailable", text: handoffText });
  }
});

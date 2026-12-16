import assert from "node:assert/strict";
import test from "node:test";
import { tryDeterministicReply } from "../src/deterministic-router.ts";

test("resolve pedido de fatura / 2a via 100% por programacao sem gastar IA", () => {
  const result = tryDeterministicReply({
    tenantName: "Contabilidade Winp",
    customerMessage: "Oi, pode me enviar a 2ª via da minha fatura?",
    openInvoices: [
      {
        reference_code: "FAT-2026-01",
        description: "Honorários Dezembro",
        amount_cents: 35000,
        due_date: "2026-12-20",
        status: "open",
        payment_link: "https://pagar.winp.com.br/fat-01",
      },
    ],
  });

  assert.ok(result);
  assert.equal(result.intent, "invoice_lookup");
  assert.equal(result.tokensSaved, true);
  assert.match(result.reply, /FAT-2026-01/);
  assert.match(result.reply, /350,00/);
  assert.match(result.reply, /https:\/\/pagar\.winp\.com\.br\/fat-01/);
});

test("informa ausencia de faturas em aberto sem chamar IA", () => {
  const result = tryDeterministicReply({
    tenantName: "Contabilidade Winp",
    customerMessage: "Tenho algum boleto pendente?",
    openInvoices: [],
  });

  assert.ok(result);
  assert.equal(result.intent, "invoice_lookup");
  assert.match(result.reply, /não encontrei faturas em aberto/i);
});

test("resolve horario de funcionamento por programacao", () => {
  const result = tryDeterministicReply({
    tenantName: "Oficina Central",
    customerMessage: "Qual o horário de funcionamento?",
    businessHours: "Segunda a sexta, 8h às 18h",
  });

  assert.ok(result);
  assert.equal(result.intent, "business_hours");
  assert.match(result.reply, /Segunda a sexta, 8h às 18h/);
});

test("retorna null para perguntas abertas que exigem IA", () => {
  const result = tryDeterministicReply({
    tenantName: "Oficina Central",
    customerMessage: "Meu carro está fazendo um barulho na roda dianteira",
    businessHours: "Segunda a sexta, 8h às 18h",
  });

  assert.equal(result, null);
});

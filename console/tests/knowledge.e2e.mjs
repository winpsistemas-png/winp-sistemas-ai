import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";

const file = process.env.WINP_AUTH_FIXTURE;
assert.ok(file, "Informe WINP_AUTH_FIXTURE com o caminho do arquivo local de teste.");
const { appUrl, supabaseUrl, publicKey, tenantA, tenantB, accounts } = JSON.parse(
  await readFile(file, "utf8"),
);
const base = process.env.WINP_APP_URL ?? appUrl;
const control = "Prazo do produto fictício B";
const entries = [
  {
    kind: "faq",
    title: "Como solicitar a amostra fictícia?",
    body: "Exemplo LUCOF: registre o pedido com a equipe de testes.",
    price: "",
  },
  {
    kind: "catalog",
    title: "Kit demonstração LUCOF",
    body: "Item fictício de demonstração para o piloto.",
    price: "",
  },
  {
    kind: "price",
    title: "Kit demonstração LUCOF",
    body: "Preço fictício para teste. Sem validade comercial.",
    price: "49,90",
  },
];

async function api(credentials) {
  const client = createClient(supabaseUrl, publicKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error } = await client.auth.signInWithPassword(credentials);
  assert.ifError(error);
  return client;
}

async function lookup(client, company_id, entry_kind, entry_title) {
  const { data, error } = await client.rpc("lookup_knowledge", {
    company_id,
    entry_kind,
    entry_title,
  });
  assert.ifError(error);
  return data;
}

test("base fictícia da LUCOF, fallback e isolamento no Supabase", async (t) => {
  const browser = await chromium.launch({ channel: process.env.WINP_BROWSER_CHANNEL ?? "msedge" });
  t.after(() => browser.close());
  const [admin, attendant] = await Promise.all([api(accounts.admin), api(accounts.attendant)]);
  t.after(() =>
    Promise.all([
      admin.auth.signOut({ scope: "local" }),
      attendant.auth.signOut({ scope: "local" }),
    ]),
  );

  const page = await browser.newPage();
  await page.goto(new URL("/login", base).href);
  await page.getByLabel("E-mail").fill(accounts.admin.email);
  await page.getByLabel("Senha").fill(accounts.admin.password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL("**/empresa");

  const path = `/empresa/${tenantA}/conhecimento`;
  for (const item of entries) {
    const matches = await lookup(admin, tenantA, item.kind, item.title);
    assert.ok(matches.length <= 1);
    await page.goto(new URL(path, base).href);
    const kindLabel = { faq: "FAQ", catalog: "Catálogo", price: "Preço" }[item.kind];
    const card = page
      .getByRole("article")
      .filter({ has: page.getByRole("heading", { name: item.title, exact: true }) })
      .filter({ has: page.getByText(kindLabel, { exact: true }).and(page.locator("p")) });
    const editing = matches.length === 1;
    if (editing) {
      await card.getByText("Editar registro", { exact: true }).click();
    } else {
      await page.getByText("Novo registro", { exact: true }).click();
    }
    const form = editing
      ? card.locator("form")
      : page.locator("details").filter({ hasText: "Novo registro" }).locator("form");
    await form.getByLabel("Tipo", { exact: true }).selectOption(item.kind);
    await form.getByLabel("Título", { exact: true }).fill(item.title);
    await form.getByLabel("Conteúdo", { exact: true }).fill(item.body);
    await form.getByLabel("Valor em reais, para registros do tipo Preço").fill(item.price);
    await form.getByRole("button").click();
    await page.getByRole("status").filter({ hasText: "Registro salvo." }).waitFor();

    await page.getByLabel("Tipo da consulta").selectOption(item.kind);
    await page.getByLabel("Título da consulta").fill(item.title.toLowerCase());
    await page.getByRole("button", { name: "Consultar", exact: true }).click();
    const section = page.getByRole("region", { name: "Consultar a base" });
    await section.getByText(item.body, { exact: true }).waitFor();
    if (item.kind === "price") {
      await section.getByText(/R\$\s*49,90/).waitFor();
      const [saved] = await lookup(admin, tenantA, "price", item.title);
      assert.equal(saved.price_cents, 4990);
    }
  }

  for (const title of [control, "Registro fictício inexistente"]) {
    await page.getByLabel("Tipo da consulta").selectOption("faq");
    await page.getByLabel("Título da consulta").fill(title);
    await page.getByRole("button", { name: "Consultar", exact: true }).click();
    await page.waitForURL((url) => url.searchParams.get("termo") === title);
    await page
      .getByText(
        "Não encontrei informação confirmada na base desta empresa. Posso encaminhar você para um atendente.",
        { exact: true },
      )
      .waitFor();
  }
  assert.equal(
    (await page.goto(new URL(`/empresa/${tenantB}/conhecimento`, base).href)).status(),
    404,
  );
  assert.deepEqual(await lookup(admin, tenantB, "faq", control), []);
  assert.deepEqual(await lookup(attendant, tenantA, "faq", entries[0].title), []);
  const [own] = await lookup(attendant, tenantB, "faq", control);
  assert.equal(own.title, control);
  const crossWrite = await admin
    .from("knowledge")
    .insert({ tenant_id: tenantB, kind: "faq", title: "Bloqueado", body: "Teste" });
  assert.equal(crossWrite.error?.code, "42501");
  const attendantWrite = await attendant
    .from("knowledge")
    .update({ body: "Bloqueado" })
    .eq("tenant_id", tenantB)
    .eq("id", own.id)
    .select("id");
  assert.ifError(attendantWrite.error);
  assert.deepEqual(attendantWrite.data, []);
});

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
const pilot = "Assistente LUCOF — piloto";
const control = "Agente de controle — Empresa B";
const settings = {
  name: pilot,
  instructions: "Atenda em português brasileiro. Encaminhe quando faltar informação.",
  rules: "Não invente preços, estoque ou condições comerciais.",
  tone: "Profissional e direto",
};

async function login(page, credentials) {
  await page.goto(new URL("/login", base).href);
  await page.getByLabel("E-mail").fill(credentials.email);
  await page.getByLabel("Senha").fill(credentials.password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL("**/empresa");
}

async function api(credentials) {
  const client = createClient(supabaseUrl, publicKey, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
  const { error } = await client.auth.signInWithPassword(credentials);
  assert.ifError(error);
  return client;
}

async function save(form, enabled) {
  await form.getByLabel("Nome", { exact: true }).fill(settings.name);
  await form.getByLabel("Instruções", { exact: true }).fill(settings.instructions);
  await form.getByLabel("Regras", { exact: true }).fill(settings.rules);
  await form.getByLabel("Tom", { exact: true }).fill(settings.tone);
  await form.getByLabel("Agente habilitado").setChecked(enabled);
  await form.getByRole("button").click();
}

test("configuração persistente da LUCOF e isolamento no Supabase", async (t) => {
  const browser = await chromium.launch({ channel: process.env.WINP_BROWSER_CHANNEL ?? "msedge" });
  t.after(() => browser.close());
  const admin = await api(accounts.admin);
  t.after(() => admin.auth.signOut({ scope: "local" }));
  const attendant = await api(accounts.attendant);
  t.after(() => attendant.auth.signOut({ scope: "local" }));

  const page = await browser.newPage();
  await login(page, accounts.admin);
  await page.goto(new URL(`/empresa/${tenantA}/agentes`, base).href);
  const card = page
    .getByRole("article")
    .filter({ has: page.getByRole("heading", { name: pilot, exact: true }) });
  if (!(await card.count())) {
    await page.getByText("Novo agente", { exact: true }).click();
    await save(page.locator("details").filter({ hasText: "Novo agente" }).locator("form"), false);
    await page.getByRole("status").filter({ hasText: "Configuração salva." }).waitFor();
  }

  const saved = async () => {
    const { data, error } = await admin
      .from("agents")
      .select("id,name,instructions,rules,tone,enabled")
      .eq("tenant_id", tenantA)
      .eq("name", pilot)
      .single();
    assert.ifError(error);
    return data;
  };
  for (const enabled of [true, false]) {
    await card.getByText("Editar configuração", { exact: true }).click();
    await save(card.locator("form"), enabled);
    await page.getByRole("status").filter({ hasText: "Configuração salva." }).waitFor();
    await page.reload();
    await card.getByText(enabled ? "Habilitado" : "Desabilitado", { exact: true }).waitFor();
    const { id, ...fields } = await saved();
    assert.ok(id);
    assert.deepEqual(fields, { ...settings, enabled });
  }
  assert.equal(await page.getByRole("heading", { name: control, exact: true }).count(), 0);
  assert.equal((await page.goto(new URL(`/empresa/${tenantB}/agentes`, base).href)).status(), 404);

  const readA = await attendant.from("agents").select("id").eq("tenant_id", tenantA);
  assert.ifError(readA.error);
  assert.deepEqual(readA.data, []);
  const readB = await admin.from("agents").select("id").eq("tenant_id", tenantB);
  assert.ifError(readB.error);
  assert.deepEqual(readB.data, []);

  for (const [client, tenant] of [
    [admin, tenantB],
    [attendant, tenantB],
  ]) {
    const denied = await client
      .from("agents")
      .insert({ tenant_id: tenant, name: "Inserção bloqueada" });
    assert.equal(denied.error?.code, "42501");
  }

  const readOwn = await attendant
    .from("agents")
    .select("id,name")
    .eq("tenant_id", tenantB)
    .eq("name", control)
    .single();
  assert.ifError(readOwn.error);
  for (const client of [admin, attendant]) {
    const update = await client
      .from("agents")
      .update({ name: "Alteração bloqueada" })
      .eq("tenant_id", tenantB)
      .eq("id", readOwn.data.id)
      .select("id");
    assert.ifError(update.error);
    assert.deepEqual(update.data, []);
  }
  const pilotRow = await saved();
  const move = await admin
    .from("agents")
    .update({ tenant_id: tenantB })
    .eq("tenant_id", tenantA)
    .eq("id", pilotRow.id)
    .select("id");
  assert.equal(move.error?.code, "42501");

  const readOnly = await browser.newPage();
  await login(readOnly, accounts.attendant);
  await readOnly.goto(new URL(`/empresa/${tenantB}/agentes`, base).href);
  await readOnly.getByRole("heading", { name: control, exact: true }).waitFor();
  assert.equal(await readOnly.getByText("Novo agente", { exact: true }).count(), 0);
  assert.equal(await readOnly.getByText("Editar configuração", { exact: true }).count(), 0);
  assert.equal(
    (await readOnly.goto(new URL(`/empresa/${tenantA}/agentes`, base).href)).status(),
    404,
  );
});

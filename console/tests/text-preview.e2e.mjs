import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";

const fixture = process.env.WINP_AUTH_FIXTURE;
assert.ok(fixture, "Informe WINP_AUTH_FIXTURE.");
const { appUrl, supabaseUrl, publicKey, tenantA, tenantB, accounts } = JSON.parse(
  await readFile(fixture, "utf8"),
);
const base = process.env.WINP_APP_URL ?? appUrl;
const live = process.env.WINP_EXPECT_OPENAI === "1";

test("prévia da LUCOF com Supabase e fallback sem fonte", async (t) => {
  const browser = await chromium.launch({ channel: process.env.WINP_BROWSER_CHANNEL ?? "msedge" });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(new URL("/login", base).href);
  await page.getByLabel("E-mail").fill(accounts.admin.email);
  await page.getByLabel("Senha").fill(accounts.admin.password);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await page.waitForURL("**/empresa");
  await page.goto(new URL(`/empresa/${tenantA}/conhecimento`, base).href);
  const preview = page.getByRole("region", { name: "Testar resposta textual" });
  await preview
    .getByLabel("Agente da prévia")
    .selectOption({ label: "Assistente LUCOF — piloto (desabilitado)" });

  async function submit(kind, title, question, result) {
    await preview.getByLabel("Tipo da fonte").selectOption(kind);
    await preview.getByLabel("Título da fonte").fill(title);
    await preview.getByLabel("Pergunta", { exact: true }).fill(question);
    await Promise.all([
      page.waitForResponse(
        (response) =>
          response.request().method() === "POST" &&
          new URL(response.url()).pathname.endsWith("/conhecimento"),
      ),
      preview.getByRole("button", { name: "Testar resposta", exact: true }).click(),
    ]);
    await preview.getByRole("status").getByText(result, { exact: true }).waitFor();
  }

  for (const title of ["Prazo do produto fictício B", "FAQ inédita fictícia"]) {
    await submit(
      "faq",
      title,
      "Qual é a informação?",
      "Nenhuma fonte confirmada corresponde a esta consulta.",
    );
    await preview.getByText(/Posso encaminhar você para um atendente/).waitFor();
  }

  await submit(
    "price",
    "Kit demonstração LUCOF",
    "Qual é o preço fictício do kit demonstração LUCOF?",
    live ? "Resposta com OpenAI" : "OpenAI ainda não configurada neste ambiente.",
  );

  if (live) {
    await preview.getByText(/R\$\s*49,90/).waitFor();
    await preview.getByText("Fonte: Kit demonstração LUCOF", { exact: true }).waitFor();
  } else {
    await preview.getByText(/Posso encaminhar você para um atendente/).waitFor();
    assert.equal(await preview.getByText(/R\$\s*49,90/).count(), 0);
  }

  assert.equal(
    (await page.goto(new URL(`/empresa/${tenantB}/conhecimento`, base).href)).status(),
    404,
  );

  const client = createClient(supabaseUrl, publicKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const login = await client.auth.signInWithPassword(accounts.attendant);
  assert.ifError(login.error);
  try {
    for (const company_id of [tenantA, tenantB]) {
      const { data, error } = await client.rpc("reserve_text_response", { company_id });
      assert.ifError(error);
      assert.equal(data, false);
    }
  } finally {
    await client.auth.signOut({ scope: "local" });
  }
});

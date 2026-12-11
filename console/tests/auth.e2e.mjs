import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { test } from "node:test";
import { createClient } from "@supabase/supabase-js";
import { chromium } from "playwright";

const configPath = process.env.WINP_AUTH_FIXTURE;
assert.ok(configPath, "Informe WINP_AUTH_FIXTURE com o caminho do arquivo local de teste.");
const config = JSON.parse(await readFile(configPath, "utf8"));
const { appUrl, supabaseUrl, publicKey, tenantA, tenantB, accounts } = config;
assert.ok(appUrl && supabaseUrl && publicKey && tenantA && tenantB && tenantA !== tenantB);

const profiles = [
  {
    key: "platform",
    label: "Super admin · Diretório de empresas",
    directory: [tenantA, tenantB],
    own: null,
  },
  { key: "admin", label: "Admin da empresa", directory: [tenantA], own: tenantA },
  { key: "attendant", label: "Atendente", directory: [tenantB], own: tenantB },
];

test("login real, sessão e isolamento no Supabase", async (t) => {
  const browser = await chromium.launch({ channel: process.env.WINP_BROWSER_CHANNEL ?? "msedge" });
  t.after(() => browser.close());

  for (const { key, label, directory, own } of profiles) {
    await t.test(key, async () => {
      const page = await browser.newPage();
      const { email, password } = accounts[key];
      const supabase = createClient(supabaseUrl, publicKey, {
        auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
      });

      try {
        await page.goto(new URL("/empresa", appUrl).href);
        assert.equal(new URL(page.url()).pathname, "/login");
        await page.getByLabel("E-mail").fill(email);
        await page.getByLabel("Senha").fill(password);
        await page.getByRole("button", { name: "Entrar", exact: true }).click();
        await page.waitForURL("**/empresa");
        await page.reload();
        await page.getByRole("heading", { name: "Empresas", exact: true }).waitFor();

        if (own) {
          await page.locator(`a[href="/empresa/${own}/dashboard"]`).click();
          await page.getByText(label, { exact: true }).waitFor();
          await page.getByRole("heading", { name: "Dashboard", exact: true }).waitFor();
        } else {
          await page.getByText(label, { exact: true }).waitFor();
        }

        for (const blocked of [tenantA, tenantB].filter((id) => id !== own)) {
          const response = await page.goto(new URL(`/empresa/${blocked}/dashboard`, appUrl).href);
          assert.equal(response.status(), 404);
        }

        await page.goto(new URL("/empresa", appUrl).href);
        await page.getByRole("button", { name: "Sair", exact: true }).click();
        await page.waitForURL("**/login");
        await page.goto(new URL("/empresa", appUrl).href);
        assert.equal(new URL(page.url()).pathname, "/login");

        const signIn = await supabase.auth.signInWithPassword({ email, password });
        assert.ifError(signIn.error);
        assert.ok(signIn.data.session);
        const refresh = await supabase.auth.refreshSession();
        assert.ifError(refresh.error);
        assert.ok(refresh.data.session);
        const tenants = await supabase.from("tenants").select("id").in("id", [tenantA, tenantB]);
        assert.ifError(tenants.error);
        assert.deepEqual(tenants.data.map((row) => row.id).sort(), [...directory].sort());

        const audit = await supabase
          .from("audit_logs")
          .select("tenant_id")
          .in("tenant_id", [tenantA, tenantB]);
        assert.ifError(audit.error);
        assert.deepEqual(
          [...new Set(audit.data.map((row) => row.tenant_id))],
          key === "admin" ? [tenantA] : [],
        );
      } finally {
        try {
          await supabase.auth.signOut({ scope: "local" });
        } finally {
          await page.close();
        }
      }
    });
  }
});

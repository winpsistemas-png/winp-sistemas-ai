import assert from "node:assert/strict";
import test from "node:test";

const origin = new URL(process.env.WINP_APP_URL ?? "http://127.0.0.1:4173");

for (const path of ["/empresa", "/empresa/00000000-0000-4000-8000-000000000001/dashboard"]) {
  test("sem sessão, redireciona " + path + " para o login", async () => {
    const response = await fetch(new URL(path, origin), { redirect: "manual" });
    assert.ok([302, 303, 307, 308].includes(response.status), String(response.status));
    assert.equal(
      new URL(response.headers.get("location"), origin).href,
      new URL("/login", origin).href,
    );
  });
}

for (const [path, pattern] of [
  ["/login", /<input[^>]+type="password"/],
  ["/demo/dashboard", /LUCOF/i],
]) {
  test("renderiza " + path, async () => {
    const response = await fetch(new URL(path, origin), { redirect: "manual" });
    assert.equal(response.status, 200);
    assert.ok(pattern.test(await response.text()));
  });
}

for (const reason of ["origem", "campos"]) {
  test("login sem credenciais rejeitado por " + reason, async () => {
    const response = await fetch(new URL("/login/entrar", origin), {
      method: "POST",
      headers: reason === "campos" ? { Origin: origin.origin } : {},
      body: new URLSearchParams(),
      redirect: "manual",
    });
    assert.equal(response.status, 303);
    assert.equal(response.headers.get("location"), new URL("/login?erro=" + reason, origin).href);
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    assert.equal(response.headers.has("set-cookie"), false);
  });
}

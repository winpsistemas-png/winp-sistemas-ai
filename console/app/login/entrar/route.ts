import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";
import { connection } from "@/lib/supabase";

export async function POST(request: NextRequest) {
  const origin = new URL(request.url).origin;
  const redirectTo = (path: string) =>
    NextResponse.redirect(new URL(path, origin), {
      status: 303,
      headers: { "Cache-Control": "private, no-store" },
    });
  const fail = (reason: string) => redirectTo("/login?erro=" + reason);
  if (request.headers.get("origin") !== origin) return fail("origem");
  const config = connection();
  if (!config) return fail("servico");
  const form = await request.formData().catch(() => null);
  const email = form?.get("email");
  const password = form?.get("password");
  if (
    typeof email !== "string" ||
    !email.trim() ||
    email.length > 254 ||
    typeof password !== "string" ||
    !password ||
    password.length > 1024
  )
    return fail("campos");
  const response = redirectTo("/empresa");
  const client = createServerClient(config.url, config.key, {
    cookies: {
      getAll: () => request.cookies.getAll(),
      setAll: (items) => {
        for (const { name, value, options } of items) {
          response.cookies.set(name, value, { ...options, secure: origin.startsWith("https:") });
        }
      },
    },
  });
  try {
    const { data, error } = await client.auth.signInWithPassword({ email: email.trim(), password });
    if (error?.status === 429) return fail("limite");
    if (error?.code === "invalid_credentials") return fail("credenciais");
    if (error || !data.session || !response.cookies.getAll().length) return fail("servico");
    return response;
  } catch {
    return fail("servico");
  }
}

"use server";

import { redirect } from "next/navigation";
import { serverClient } from "@/lib/supabase";

export async function signIn(form: FormData) {
  const supabase = await serverClient();
  if (!supabase) redirect("/login");
  const email = form.get("email");
  const password = form.get("password");
  if (
    typeof email !== "string" ||
    typeof password !== "string" ||
    !email.trim() ||
    !password ||
    email.length > 254 ||
    password.length > 1024
  ) {
    redirect("/login?erro=1");
  }
  const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
  if (error) redirect("/login?erro=1");
  redirect("/empresa");
}

export async function signOut() {
  const supabase = await serverClient();
  if (supabase) {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) redirect("/empresa?erro=saida");
  }
  redirect("/login");
}

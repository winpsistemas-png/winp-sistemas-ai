"use server";

import { redirect } from "next/navigation";
import { serverClient } from "@/lib/supabase";

export async function signOut() {
  const supabase = await serverClient();
  if (supabase) {
    const { error } = await supabase.auth.signOut({ scope: "local" });
    if (error) redirect("/empresa?erro=saida");
  }
  redirect("/login");
}

import { cache } from "react";
import { redirect } from "next/navigation";
import { serverClient } from "@/lib/supabase";

export const requireSession = cache(async () => {
  const supabase = await serverClient();
  if (!supabase) redirect("/login");
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims.sub) redirect("/login");
  return { supabase, userId: data.claims.sub };
});

export function isUuid(value: string) {
  return /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(value);
}

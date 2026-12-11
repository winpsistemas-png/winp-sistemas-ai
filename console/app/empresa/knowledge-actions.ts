"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { isUuid, requireSession } from "@/lib/access";
import { parseKnowledge } from "@/lib/knowledge";

export async function saveKnowledge(tenant: string, entryId: string | null, form: FormData) {
  if (!isUuid(tenant) || (entryId !== null && !isUuid(entryId))) notFound();
  const { supabase, userId } = await requireSession();
  const { data: membership, error: membershipError } = await supabase
    .from("memberships")
    .select("role")
    .eq("tenant_id", tenant)
    .eq("user_id", userId)
    .maybeSingle();
  if (membershipError) throw new Error("Falha ao verificar permissão.");
  if (membership?.role !== "company_admin") notFound();

  const path = `/empresa/${tenant}/conhecimento`;
  const entry = parseKnowledge(form);
  if (!entry) redirect(`${path}?resultado=invalido`);

  const query = entryId
    ? supabase.from("knowledge").update(entry).eq("tenant_id", tenant).eq("id", entryId)
    : supabase.from("knowledge").insert({ ...entry, tenant_id: tenant });
  const { data, error } = await query.select("id").maybeSingle();
  if (error) redirect(`${path}?resultado=erro`);
  if (!data) notFound();

  revalidatePath(path);
  redirect(`${path}?resultado=salvo`);
}

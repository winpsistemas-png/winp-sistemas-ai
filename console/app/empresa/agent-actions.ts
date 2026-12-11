"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { requireSession, isUuid } from "@/lib/access";
import { parseAgent } from "@/lib/agent-fields";

export async function saveAgent(tenant: string, agentId: string | null, form: FormData) {
  if (!isUuid(tenant) || (agentId !== null && !isUuid(agentId))) notFound();
  const { supabase, userId } = await requireSession();
  const { data: membership, error: membershipError } = await supabase
    .from("memberships")
    .select("role")
    .eq("tenant_id", tenant)
    .eq("user_id", userId)
    .maybeSingle();
  if (membershipError) throw new Error("Falha ao verificar permissão.");
  if (membership?.role !== "company_admin") notFound();

  const path = `/empresa/${tenant}/agentes`;
  const settings = parseAgent(form);
  if (!settings) redirect(`${path}?resultado=invalido`);

  const query = agentId
    ? supabase.from("agents").update(settings).eq("tenant_id", tenant).eq("id", agentId)
    : supabase.from("agents").insert({ ...settings, tenant_id: tenant });
  const { error, data } = await query.select("id").maybeSingle();
  if (error) redirect(`${path}?resultado=erro`);
  if (!data) notFound();
  revalidatePath(path);
  redirect(`${path}?resultado=salvo`);
}

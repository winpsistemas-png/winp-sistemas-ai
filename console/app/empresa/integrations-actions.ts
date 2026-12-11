"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { isUuid, requireSession } from "@/lib/access";

export async function saveChannelSettings(tenant: string, channelId: string, form: FormData) {
  if (!isUuid(tenant) || !isUuid(channelId)) notFound();
  const { supabase, userId } = await requireSession();
  const membership = await supabase
    .from("memberships")
    .select("role")
    .eq("tenant_id", tenant)
    .eq("user_id", userId)
    .maybeSingle();
  if (membership.error) throw new Error("Falha ao verificar permissão.");
  if (membership.data?.role !== "company_admin") notFound();

  const label = form.get("display_label");
  const handoffMessage = form.get("handoff_message");
  const path = `/empresa/${tenant}/integracoes`;

  if (
    typeof label !== "string" ||
    label.trim().length > 120 ||
    typeof handoffMessage !== "string" ||
    !handoffMessage.trim() ||
    handoffMessage.trim().length > 1000
  ) {
    redirect(`${path}?resultado=invalido`);
  }

  const { data, error } = await supabase
    .from("channels")
    .update({
      display_label: label.trim(),
      handoff_message: handoffMessage.trim(),
      updated_at: new Date().toISOString(),
    })
    .eq("tenant_id", tenant)
    .eq("id", channelId)
    .select("id")
    .maybeSingle();

  if (error) redirect(`${path}?resultado=erro`);
  if (!data) notFound();

  revalidatePath(path);
  redirect(`${path}?resultado=salvo`);
}

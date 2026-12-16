"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { isUuid, requireSession } from "@/lib/access";

export async function createDocumentRequest(tenant: string, form: FormData) {
  if (!isUuid(tenant)) notFound();
  const contactId =
    typeof form.get("contact_id") === "string" ? String(form.get("contact_id")) : "";
  const title = typeof form.get("title") === "string" ? String(form.get("title")).trim() : "";
  const competence =
    typeof form.get("competence") === "string" ? String(form.get("competence")).trim() : "";
  const dueDateRaw =
    typeof form.get("due_date") === "string" ? String(form.get("due_date")).trim() : "";
  const notes = typeof form.get("notes") === "string" ? String(form.get("notes")).trim() : "";

  if (
    !isUuid(contactId) ||
    !title ||
    title.length > 160 ||
    (dueDateRaw && !/^\d{4}-\d{2}-\d{2}$/.test(dueDateRaw))
  ) {
    redirect(`/empresa/${tenant}/documentos?resultado=invalido`);
  }

  const { supabase } = await requireSession();
  const { error } = await supabase.from("document_requests").insert({
    tenant_id: tenant,
    contact_id: contactId,
    title,
    competence: competence.slice(0, 20),
    due_date: dueDateRaw || null,
    status: "pending",
    notes: notes.slice(0, 1000),
  });

  if (error) redirect(`/empresa/${tenant}/documentos?resultado=erro`);
  revalidatePath(`/empresa/${tenant}/documentos`);
  redirect(`/empresa/${tenant}/documentos?resultado=salvo`);
}

export async function updateDocumentStatus(
  tenant: string,
  requestId: string,
  nextStatus: "received" | "approved",
) {
  if (!isUuid(tenant) || !isUuid(requestId)) notFound();
  const { supabase } = await requireSession();
  const { error } = await supabase
    .from("document_requests")
    .update({ status: nextStatus, updated_at: new Date().toISOString() })
    .eq("tenant_id", tenant)
    .eq("id", requestId);

  if (error) redirect(`/empresa/${tenant}/documentos?resultado=erro`);
  revalidatePath(`/empresa/${tenant}/documentos`);
  redirect(`/empresa/${tenant}/documentos?resultado=atualizado`);
}

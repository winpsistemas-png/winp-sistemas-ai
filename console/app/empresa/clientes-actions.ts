"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { isUuid, requireSession } from "@/lib/access";

function readText(form: FormData, key: string, max: number): string {
  const val = form.get(key);
  return typeof val === "string" ? val.trim().slice(0, max) : "";
}

export async function createClientContact(tenant: string, form: FormData) {
  if (!isUuid(tenant)) notFound();
  const displayName = readText(form, "display_name", 120);
  const rawPhone = readText(form, "phone", 30).replace(/\D+/g, "");
  const documentNumber = readText(form, "document_number", 32);
  const email = readText(form, "email", 254);
  const notes = readText(form, "notes", 1000);

  if (!displayName || (rawPhone && (rawPhone.length < 8 || rawPhone.length > 20))) {
    redirect(`/empresa/${tenant}/clientes?aba=base&resultado=invalido`);
  }

  const { supabase } = await requireSession();
  const { error } = await supabase.from("contacts").insert({
    tenant_id: tenant,
    display_name: displayName,
    phone: rawPhone || null,
    document_number: documentNumber,
    email,
    notes,
  });

  if (error) {
    redirect(`/empresa/${tenant}/clientes?aba=base&resultado=erro`);
  }

  revalidatePath(`/empresa/${tenant}/clientes`);
  revalidatePath(`/empresa/${tenant}/financeiro`);
  revalidatePath(`/empresa/${tenant}/documentos`);
  redirect(`/empresa/${tenant}/clientes?aba=base&resultado=salvo`);
}

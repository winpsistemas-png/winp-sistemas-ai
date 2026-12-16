"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { isUuid, requireSession } from "@/lib/access";

function parseCurrencyToCents(raw: FormDataEntryValue | null): number | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/\s+/g, "").replace(/\./g, "").replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const cents = Math.round(Number(cleaned) * 100);
  return Number.isSafeInteger(cents) && cents >= 1 && cents <= 100000000 ? cents : null;
}

export async function createInvoice(tenant: string, form: FormData) {
  if (!isUuid(tenant)) notFound();
  const contactId =
    typeof form.get("contact_id") === "string" ? String(form.get("contact_id")) : "";
  const referenceCode =
    typeof form.get("reference_code") === "string" ? String(form.get("reference_code")).trim() : "";
  const description =
    typeof form.get("description") === "string" ? String(form.get("description")).trim() : "";
  const amountCents = parseCurrencyToCents(form.get("amount"));
  const dueDate =
    typeof form.get("due_date") === "string" ? String(form.get("due_date")).trim() : "";
  const paymentLink =
    typeof form.get("payment_link") === "string" ? String(form.get("payment_link")).trim() : "";
  const barcode = typeof form.get("barcode") === "string" ? String(form.get("barcode")).trim() : "";

  if (
    !isUuid(contactId) ||
    !referenceCode ||
    referenceCode.length > 60 ||
    !description ||
    description.length > 200 ||
    amountCents === null ||
    !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)
  ) {
    redirect(`/empresa/${tenant}/financeiro?resultado=invalido`);
  }

  const { supabase } = await requireSession();
  const { error } = await supabase.from("invoices").insert({
    tenant_id: tenant,
    contact_id: contactId,
    reference_code: referenceCode,
    description,
    amount_cents: amountCents,
    due_date: dueDate,
    status: "open",
    payment_link: paymentLink.slice(0, 500),
    barcode: barcode.slice(0, 160),
  });

  if (error) redirect(`/empresa/${tenant}/financeiro?resultado=erro`);
  revalidatePath(`/empresa/${tenant}/financeiro`);
  redirect(`/empresa/${tenant}/financeiro?resultado=fatura`);
}

export async function markInvoicePaid(tenant: string, invoiceId: string) {
  if (!isUuid(tenant) || !isUuid(invoiceId)) notFound();
  const { supabase } = await requireSession();
  const { error } = await supabase
    .from("invoices")
    .update({ status: "paid", paid_at: new Date().toISOString() })
    .eq("tenant_id", tenant)
    .eq("id", invoiceId);

  if (error) redirect(`/empresa/${tenant}/financeiro?resultado=erro`);
  revalidatePath(`/empresa/${tenant}/financeiro`);
  redirect(`/empresa/${tenant}/financeiro?resultado=paga`);
}

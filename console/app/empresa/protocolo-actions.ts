"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { isUuid, requireSession } from "@/lib/access";
import { isSegmentSlug, parseProhibitedTerms, segmentTemplates } from "@/lib/segment-templates";

function readText(form: FormData, key: string, max: number): string {
  const value = form.get(key);
  return typeof value === "string" ? value.trim().slice(0, max) : "";
}

export async function saveProtocol(tenant: string, form: FormData) {
  if (!isUuid(tenant)) notFound();

  const segmentSlug = form.get("segment_slug");
  if (!isSegmentSlug(segmentSlug)) {
    redirect(`/empresa/${tenant}/protocolo?resultado=invalido`);
  }

  const timeoutRaw = Number(form.get("escalation_timeout_minutes") ?? 15);
  const timeout =
    Number.isSafeInteger(timeoutRaw) && timeoutRaw >= 1 && timeoutRaw <= 240 ? timeoutRaw : null;
  if (timeout === null) {
    redirect(`/empresa/${tenant}/protocolo?resultado=invalido`);
  }

  const businessHours = readText(form, "business_hours", 300) || "Segunda a sexta, 8h às 18h";
  const timezone = readText(form, "timezone", 60) || "America/Sao_Paulo";
  const approvedByName = readText(form, "approved_by_name", 120);
  const markApproved = form.get("mark_approved") === "on" && Boolean(approvedByName);

  const { supabase } = await requireSession();
  const { error } = await supabase.from("tenant_protocols").upsert(
    {
      tenant_id: tenant,
      segment_slug: segmentSlug,
      business_hours: businessHours,
      timezone,
      primary_contact_name: readText(form, "primary_contact_name", 120),
      primary_contact_phone: readText(form, "primary_contact_phone", 30),
      primary_contact_email: readText(form, "primary_contact_email", 254),
      secondary_contact_name: readText(form, "secondary_contact_name", 120),
      secondary_contact_phone: readText(form, "secondary_contact_phone", 30),
      secondary_contact_email: readText(form, "secondary_contact_email", 254),
      escalation_timeout_minutes: timeout,
      emergency_service_name:
        readText(form, "emergency_service_name", 160) ||
        segmentTemplates[segmentSlug].emergencyServiceName,
      emergency_service_phone:
        readText(form, "emergency_service_phone", 30) ||
        segmentTemplates[segmentSlug].emergencyServicePhone,
      normal_guidance: readText(form, "normal_guidance", 2000),
      moderate_guidance: readText(form, "moderate_guidance", 2000),
      urgent_guidance: readText(form, "urgent_guidance", 2000),
      emergency_guidance: readText(form, "emergency_guidance", 2000),
      prohibited_terms: parseProhibitedTerms(readText(form, "prohibited_terms", 2000)),
      approved_by_name: approvedByName,
      approved_at: markApproved ? new Date().toISOString() : null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "tenant_id" },
  );

  if (error) {
    redirect(`/empresa/${tenant}/protocolo?resultado=erro`);
  }

  revalidatePath(`/empresa/${tenant}/protocolo`);
  redirect(`/empresa/${tenant}/protocolo?resultado=salvo`);
}

export async function loadTemplateIntoProtocol(tenant: string, form: FormData) {
  if (!isUuid(tenant)) notFound();
  const segmentSlug = form.get("segment_slug");
  if (!isSegmentSlug(segmentSlug)) {
    redirect(`/empresa/${tenant}/protocolo?resultado=invalido`);
  }

  const tpl = segmentTemplates[segmentSlug];
  const { supabase } = await requireSession();
  const { error } = await supabase.from("tenant_protocols").upsert(
    {
      tenant_id: tenant,
      segment_slug: tpl.slug,
      emergency_service_name: tpl.emergencyServiceName,
      emergency_service_phone: tpl.emergencyServicePhone,
      normal_guidance: tpl.normalGuidance,
      moderate_guidance: tpl.moderateGuidance,
      urgent_guidance: tpl.urgentGuidance,
      emergency_guidance: tpl.emergencyGuidance,
      prohibited_terms: tpl.prohibitedTerms,
      approved_at: null,
      updated_at: new Date().toISOString(),
    },
    { onConflict: "tenant_id" },
  );

  if (error) {
    redirect(`/empresa/${tenant}/protocolo?resultado=erro`);
  }

  revalidatePath(`/empresa/${tenant}/protocolo`);
  redirect(`/empresa/${tenant}/protocolo?resultado=template`);
}

"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { isUuid, requireSession } from "@/lib/access";
import { isModuleStatus, isPlatformModuleKey } from "@/lib/modules";
import { isSegmentSlug } from "@/lib/segment-templates";

export async function updateTenantModule(tenant: string, form: FormData) {
  if (!isUuid(tenant)) notFound();
  const moduleName = form.get("module");
  const nextStatus = form.get("status");
  if (!isPlatformModuleKey(moduleName) || !isModuleStatus(nextStatus)) {
    redirect("/empresa?erro=modulo");
  }

  const { supabase } = await requireSession();
  const { data, error } = await supabase.rpc("set_tenant_module", {
    company_id: tenant,
    module_name: moduleName,
    next_status: nextStatus,
  });

  if (error || data !== true) {
    redirect("/empresa?erro=modulo");
  }

  revalidatePath("/empresa");
  revalidatePath(`/empresa/${tenant}/dashboard`);
  revalidatePath(`/empresa/${tenant}/gestao`);
  redirect("/empresa?modulo=1");
}

export async function applySegmentTemplate(tenant: string, form: FormData) {
  if (!isUuid(tenant)) notFound();
  const templateSlug = form.get("template");
  if (!isSegmentSlug(templateSlug)) {
    redirect("/empresa?erro=template");
  }

  const { supabase } = await requireSession();
  const { data, error } = await supabase.rpc("apply_segment_template", {
    company_id: tenant,
    template_slug: templateSlug,
  });

  if (error || data !== true) {
    redirect("/empresa?erro=template");
  }

  revalidatePath("/empresa");
  revalidatePath(`/empresa/${tenant}/dashboard`);
  revalidatePath(`/empresa/${tenant}/gestao`);
  revalidatePath(`/empresa/${tenant}/protocolo`);
  redirect("/empresa?template=1");
}

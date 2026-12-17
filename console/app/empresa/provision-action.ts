"use server";

import { redirect } from "next/navigation";
import { requireSession } from "@/lib/access";
import { isSegmentSlug } from "@/lib/segment-templates";

export async function provisionCompany(form: FormData) {
  const code = form.get("code");
  const name = form.get("name");
  const email = form.get("email");
  const rawSegment = form.get("segment");
  const segment = isSegmentSlug(rawSegment) ? rawSegment : "personalizado";

  if (
    typeof code !== "string" ||
    !/^[a-z0-9][a-z0-9-]{1,39}$/.test(code) ||
    typeof name !== "string" ||
    name.trim().length < 2 ||
    name.trim().length > 120 ||
    typeof email !== "string" ||
    !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()) ||
    email.length > 254
  ) {
    redirect("/empresa?erro=dados");
  }

  const { supabase } = await requireSession();
  const { data, error } = await supabase.rpc("provision_company", {
    company_code: code,
    company_name: name.trim(),
    owner_email: email.trim(),
    initial_segment: segment,
  });
  if (error || !data) redirect("/empresa?erro=cadastro");
  redirect("/empresa?criada=1");
}

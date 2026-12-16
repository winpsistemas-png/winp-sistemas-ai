"use server";

import { revalidatePath } from "next/cache";
import { notFound, redirect } from "next/navigation";
import { isUuid, requireSession } from "@/lib/access";
import { defaultBrainModel, runBrainAssistant, type BrainBusinessSnapshot } from "@/lib/brain-ai";
import {
  isModuleEnabled,
  isModuleStatus,
  isPlatformModuleKey,
  type PlatformModuleKey,
} from "@/lib/modules";

function parseCurrencyToCents(raw: FormDataEntryValue | null): number | null {
  if (typeof raw !== "string") return null;
  const cleaned = raw.trim().replace(/\s+/g, "").replace(/\./g, "").replace(",", ".");
  if (!/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const cents = Math.round(Number(cleaned) * 100);
  return Number.isSafeInteger(cents) && cents >= 0 && cents <= 100000000 ? cents : null;
}

function parseIntRange(raw: FormDataEntryValue | null, min: number, max: number): number | null {
  if (typeof raw !== "string" || !/^-?\d+$/.test(raw.trim())) return null;
  const value = Number(raw.trim());
  return Number.isSafeInteger(value) && value >= min && value <= max ? value : null;
}

export async function createProduct(tenant: string, form: FormData) {
  if (!isUuid(tenant)) notFound();
  const name = typeof form.get("name") === "string" ? String(form.get("name")).trim() : "";
  const sku = typeof form.get("sku") === "string" ? String(form.get("sku")).trim() : "";
  const description =
    typeof form.get("description") === "string" ? String(form.get("description")).trim() : "";
  const priceCents = parseCurrencyToCents(form.get("price"));
  const costCents = form.get("cost") ? parseCurrencyToCents(form.get("cost")) : 0;
  const stock = form.get("stock") ? parseIntRange(form.get("stock"), 0, 1000000) : 0;
  const minStock = form.get("min_stock") ? parseIntRange(form.get("min_stock"), 0, 1000000) : 0;

  if (
    !name ||
    name.length > 120 ||
    !sku ||
    sku.length > 50 ||
    priceCents === null ||
    costCents === null ||
    stock === null ||
    minStock === null
  ) {
    redirect(`/empresa/${tenant}/gestao?resultado=invalido`);
  }

  const { supabase } = await requireSession();
  const { error } = await supabase.from("products").insert({
    tenant_id: tenant,
    name,
    sku,
    description: description.slice(0, 2000),
    price_cents: priceCents,
    cost_cents: costCents,
    stock,
    min_stock: minStock,
  });

  if (error) redirect(`/empresa/${tenant}/gestao?resultado=erro`);
  revalidatePath(`/empresa/${tenant}/gestao`);
  redirect(`/empresa/${tenant}/gestao?resultado=produto`);
}

export async function createLedgerEntry(tenant: string, form: FormData) {
  if (!isUuid(tenant)) notFound();
  const entryType = form.get("entry_type");
  const category =
    typeof form.get("category") === "string" && String(form.get("category")).trim()
      ? String(form.get("category")).trim().slice(0, 60)
      : "Geral";
  const description =
    typeof form.get("description") === "string" ? String(form.get("description")).trim() : "";
  const amountCents = parseCurrencyToCents(form.get("amount"));
  const dueDate =
    typeof form.get("due_date") === "string" ? String(form.get("due_date")).trim() : "";
  const paid = form.get("paid") === "on";

  if (
    (entryType !== "income" && entryType !== "expense") ||
    !description ||
    description.length > 200 ||
    amountCents === null ||
    amountCents < 1 ||
    !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)
  ) {
    redirect(`/empresa/${tenant}/gestao?resultado=invalido`);
  }

  const { supabase } = await requireSession();
  const { error } = await supabase.from("ledger_entries").insert({
    tenant_id: tenant,
    entry_type: entryType,
    category,
    description,
    amount_cents: amountCents,
    due_date: dueDate,
    paid,
  });

  if (error) redirect(`/empresa/${tenant}/gestao?resultado=erro`);
  revalidatePath(`/empresa/${tenant}/gestao`);
  redirect(`/empresa/${tenant}/gestao?resultado=financeiro`);
}

export async function createContentDraft(tenant: string, form: FormData) {
  if (!isUuid(tenant)) notFound();
  const channel = form.get("channel");
  const title = typeof form.get("title") === "string" ? String(form.get("title")).trim() : "";
  const body = typeof form.get("body") === "string" ? String(form.get("body")).trim() : "";
  const status = form.get("status") === "planned" ? "planned" : "draft";

  const allowedChannels = ["Instagram", "Facebook", "LinkedIn", "TikTok", "Site", "Outro"];
  if (
    typeof channel !== "string" ||
    !allowedChannels.includes(channel) ||
    !title ||
    title.length > 160 ||
    !body ||
    body.length > 10000
  ) {
    redirect(`/empresa/${tenant}/gestao?resultado=invalido`);
  }

  const { supabase } = await requireSession();
  const { error } = await supabase.from("content_drafts").insert({
    tenant_id: tenant,
    channel,
    title,
    body,
    status,
  });

  if (error) redirect(`/empresa/${tenant}/gestao?resultado=erro`);
  revalidatePath(`/empresa/${tenant}/gestao`);
  redirect(`/empresa/${tenant}/gestao?resultado=conteudo`);
}

export async function decideAction(
  tenant: string,
  actionId: string,
  decision: "confirm" | "reject",
) {
  if (!isUuid(tenant) || !isUuid(actionId)) notFound();
  const { supabase } = await requireSession();
  const { data, error } = await supabase.rpc("decide_business_action", {
    company_id: tenant,
    target_action_id: actionId,
    decision,
  });

  if (error || data !== true) {
    redirect(`/empresa/${tenant}/gestao?resultado=erro`);
  }

  revalidatePath(`/empresa/${tenant}/gestao`);
  redirect(
    `/empresa/${tenant}/gestao?resultado=${decision === "confirm" ? "confirmada" : "rejeitada"}`,
  );
}

export interface BrainAssistantState {
  status: "idle" | "ok" | "unavailable";
  reply: string;
  proposalCreated: boolean;
}

export async function askBrainAssistant(
  tenant: string,
  _previous: BrainAssistantState,
  form: FormData,
): Promise<BrainAssistantState> {
  if (!isUuid(tenant)) {
    return { status: "unavailable", reply: "Empresa inválida.", proposalCreated: false };
  }
  const prompt = typeof form.get("prompt") === "string" ? String(form.get("prompt")).trim() : "";
  if (!prompt) {
    return {
      status: "unavailable",
      reply: "Escreva uma pergunta ou solicitação para o Cérebro IA.",
      proposalCreated: false,
    };
  }

  const { supabase, userId } = await requireSession();
  const [company, moduleRows] = await Promise.all([
    supabase.from("tenants").select("name,segment_slug").eq("id", tenant).maybeSingle(),
    supabase.from("tenant_modules").select("module_key,status").eq("tenant_id", tenant),
  ]);

  if (company.error || !company.data || moduleRows.error) {
    return {
      status: "unavailable",
      reply: "Não foi possível carregar o contexto da empresa.",
      proposalCreated: false,
    };
  }

  const activeModules: PlatformModuleKey[] = [];
  for (const row of moduleRows.data ?? []) {
    if (
      isPlatformModuleKey(row.module_key) &&
      isModuleStatus(row.status) &&
      isModuleEnabled(row.status)
    ) {
      activeModules.push(row.module_key);
    }
  }

  const snapshot: BrainBusinessSnapshot = {
    tenantName: company.data.name,
    segmentSlug: company.data.segment_slug,
    activeModules,
  };

  if (activeModules.includes("financeiro")) {
    const { data: ledger } = await supabase
      .from("ledger_entries")
      .select("entry_type,amount_cents,paid,voided")
      .eq("tenant_id", tenant)
      .eq("voided", false)
      .limit(500);
    let paidIncomeCents = 0;
    let paidExpenseCents = 0;
    let pendingReceivableCents = 0;
    let pendingPayableCents = 0;
    for (const row of ledger ?? []) {
      if (row.paid) {
        if (row.entry_type === "income") paidIncomeCents += row.amount_cents;
        else paidExpenseCents += row.amount_cents;
      } else {
        if (row.entry_type === "income") pendingReceivableCents += row.amount_cents;
        else pendingPayableCents += row.amount_cents;
      }
    }
    snapshot.financeSummary = {
      paidIncomeCents,
      paidExpenseCents,
      pendingReceivableCents,
      pendingPayableCents,
    };
  }

  if (activeModules.includes("estoque")) {
    const { data: products } = await supabase
      .from("products")
      .select("name,sku,price_cents,stock,min_stock")
      .eq("tenant_id", tenant)
      .eq("archived", false)
      .order("created_at", { ascending: false })
      .limit(30);
    snapshot.productsSummary = (products ?? []).map((p) => ({
      name: p.name,
      sku: p.sku,
      priceCents: p.price_cents,
      stock: p.stock,
      minStock: p.min_stock,
    }));
  }

  if (activeModules.includes("redes_sociais")) {
    const { data: drafts } = await supabase
      .from("content_drafts")
      .select("channel,title,status")
      .eq("tenant_id", tenant)
      .order("updated_at", { ascending: false })
      .limit(10);
    snapshot.contentSummary = drafts ?? [];
  }

  const result = await runBrainAssistant({
    apiKey: process.env.OPENAI_API_KEY ?? "",
    model: process.env.OPENAI_TEXT_MODEL ?? defaultBrainModel,
    prompt,
    snapshot,
  });

  if (result.kind !== "ok") {
    return { status: "unavailable", reply: result.reply, proposalCreated: false };
  }

  let proposalCreated = false;
  if (result.proposal) {
    const { error } = await supabase.from("business_actions").insert({
      tenant_id: tenant,
      requested_by: userId,
      action_kind: result.proposal.kind,
      summary: result.proposal.summary,
      payload: result.proposal.payload,
      status: "pending",
    });
    if (!error) {
      proposalCreated = true;
      revalidatePath(`/empresa/${tenant}/gestao`);
    }
  }

  return {
    status: "ok",
    reply: result.reply,
    proposalCreated,
  };
}

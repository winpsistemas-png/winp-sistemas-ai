"use server";

import { notFound } from "next/navigation";
import { isUuid, requireSession } from "@/lib/access";
import {
  formatKnowledgePrice,
  isKnowledgeKind,
  knowledgeLimits,
  type KnowledgeEntry,
} from "@/lib/knowledge";
import { generateTextResponse, handoffText, recentQuestions } from "@/lib/text-response";
import { questionLimit, type TextPreviewState } from "@/lib/text-preview-state";

export async function previewText(
  tenant: string,
  previous: TextPreviewState,
  form: FormData,
): Promise<TextPreviewState> {
  if (!isUuid(tenant)) notFound();
  const { supabase, userId } = await requireSession();
  const membership = await supabase
    .from("memberships")
    .select("role")
    .eq("tenant_id", tenant)
    .eq("user_id", userId)
    .maybeSingle();
  if (membership.error) throw new Error("Falha ao verificar permissão.");
  if (membership.data?.role !== "company_admin") notFound();

  const agentId = form.get("agent");
  const kind = form.get("kind");
  const title = form.get("title");
  const question = form.get("question");
  const history = recentQuestions(previous?.history);
  if (
    typeof agentId !== "string" ||
    !isUuid(agentId) ||
    !isKnowledgeKind(kind) ||
    typeof title !== "string" ||
    !title.trim() ||
    title.trim().length > knowledgeLimits.title ||
    typeof question !== "string" ||
    !question.trim() ||
    question.trim().length > questionLimit
  ) {
    return { status: "invalid", history };
  }

  const nextHistory = recentQuestions([...history, question]);
  const fallback = (status: TextPreviewState["status"]): TextPreviewState => ({
    status,
    history: nextHistory,
    text: handoffText,
  });

  const [agent, record] = await Promise.all([
    supabase
      .from("agents")
      .select("tone,instructions,rules")
      .eq("tenant_id", tenant)
      .eq("id", agentId)
      .maybeSingle(),
    supabase
      .rpc("lookup_knowledge", { company_id: tenant, entry_kind: kind, entry_title: title.trim() })
      .maybeSingle()
      .overrideTypes<KnowledgeEntry>(),
  ]);
  if (agent.error || record.error) return fallback("unavailable");
  if (!agent.data) return fallback("invalid");
  if (!record.data) return fallback("missing");

  const key = process.env.OPENAI_API_KEY?.trim();
  if (!key) return fallback("unconfigured");
  const reservation = await supabase.rpc("reserve_text_response", { company_id: tenant });
  if (reservation.error) return fallback("unavailable");
  if (reservation.data !== true) return fallback("limited");

  const { body, price_cents, title: sourceTitle } = record.data;
  const content =
    price_cents === null
      ? body
      : [formatKnowledgePrice.format(price_cents / 100), body].filter(Boolean).join("\n");
  const result = await generateTextResponse({
    key,
    model: process.env.OPENAI_TEXT_MODEL?.trim() || "gpt-5.4-mini",
    question: question.trim(),
    history,
    agent: agent.data,
    source: { title: sourceTitle, content },
  });

  if (result.kind !== "answer") return fallback(result.kind);
  return { status: "answer", history: nextHistory, text: result.text, sourceTitle };
}

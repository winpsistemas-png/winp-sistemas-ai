import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession, isUuid } from "@/lib/access";
import { isSection } from "@/lib/sections";
import {
  isModuleStatus,
  isPlatformModuleKey,
  moduleOrder,
  moduleStatuses,
  platformModules,
  type ModuleStatus,
  type PlatformModuleKey,
} from "@/lib/modules";
import { Panel, Records } from "@/app/panel";
import { Agents } from "@/app/empresa/agents";
import { Central } from "@/app/empresa/central";
import { Gestao } from "@/app/empresa/gestao";
import { Integrations } from "@/app/empresa/integrations";
import { Knowledge } from "@/app/empresa/knowledge";
import { Protocolo } from "@/app/empresa/protocolo";

async function loadDashboardRecords(
  supabase: Awaited<ReturnType<typeof requireSession>>["supabase"],
  tenant: string,
  canViewUsage: boolean,
) {
  const [total, human, ai, waiting, usageRows, moduleRows] = await Promise.all([
    supabase
      .from("conversations")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenant),
    supabase
      .from("conversations")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenant)
      .eq("status", "human"),
    supabase
      .from("conversations")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenant)
      .eq("status", "ai"),
    supabase
      .from("conversations")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenant)
      .eq("status", "waiting"),
    canViewUsage
      ? supabase
          .from("usage")
          .select("metric,quantity")
          .eq("tenant_id", tenant)
          .order("created_at", { ascending: false })
          .limit(500)
      : null,
    supabase.from("tenant_modules").select("module_key,status").eq("tenant_id", tenant),
  ]);

  if (total.error || human.error || ai.error || waiting.error || moduleRows.error) {
    throw new Error("Falha ao consultar dados do painel.");
  }

  const items = [
    { title: String(total.count ?? 0), detail: "Conversas registradas" },
    { title: String(human.count ?? 0), detail: "Em atendimento humano" },
    { title: String(ai.count ?? 0), detail: "Em atendimento por IA" },
    { title: String(waiting.count ?? 0), detail: "Aguardando atendimento" },
  ];

  if (canViewUsage && usageRows && !usageRows.error && usageRows.data) {
    const totals = new Map<string, number>();
    for (const row of usageRows.data) {
      const value = Number(row.quantity);
      if (Number.isFinite(value)) {
        totals.set(row.metric, (totals.get(row.metric) ?? 0) + value);
      }
    }
    const outbound =
      (totals.get("whatsapp_outbound_text") ?? 0) + (totals.get("whatsapp_outbound_human") ?? 0);
    const failed = totals.get("whatsapp_outbound_failed") ?? 0;
    const tokens =
      (totals.get("openai_input_tokens") ?? 0) + (totals.get("openai_output_tokens") ?? 0);
    items.push(
      { title: String(outbound), detail: "Mensagens WhatsApp enviadas (amostra recente)" },
      { title: String(failed), detail: "Falhas de envio registradas" },
      { title: String(tokens), detail: "Tokens OpenAI registrados" },
    );
  }

  const modulesMap = new Map<PlatformModuleKey, ModuleStatus>();
  for (const row of moduleRows.data ?? []) {
    if (isPlatformModuleKey(row.module_key) && isModuleStatus(row.status)) {
      modulesMap.set(row.module_key, row.status);
    }
  }
  const modules = moduleOrder.map((key) => {
    const status = modulesMap.get(key) ?? "disabled";
    return {
      title: platformModules[key].name,
      detail: `${moduleStatuses[status]} · ${platformModules[key].summary}`,
    };
  });

  return { items, modules };
}

export default async function TenantPage({
  params,
  searchParams,
}: {
  params: Promise<{ tenant: string; section: string }>;
  searchParams: Promise<{
    resultado?: string;
    termo?: string;
    tipo?: string;
    pagina?: string;
    conversa?: string;
    status?: string;
  }>;
}) {
  const { tenant, section } = await params;
  if (!isSection(section) || !isUuid(tenant)) notFound();
  const { supabase, userId } = await requireSession();
  const [membership, company] = await Promise.all([
    supabase
      .from("memberships")
      .select("role")
      .eq("tenant_id", tenant)
      .eq("user_id", userId)
      .maybeSingle(),
    supabase.from("tenants").select("name").eq("id", tenant).maybeSingle(),
  ]);
  if (membership.error || company.error) throw new Error("Falha ao verificar acesso à empresa.");
  if (!membership.data || !company.data) notFound();

  const canEdit = membership.data.role === "company_admin";
  let content: React.ReactNode;
  if (section === "agentes") {
    const table = supabase.from("agents");
    const query = canEdit
      ? table.select("id,name,instructions,rules,tone,enabled")
      : table.select("id,name,enabled");
    const [{ data, error }, { resultado }] = await Promise.all([
      query.eq("tenant_id", tenant).order("created_at").order("id"),
      searchParams,
    ]);
    if (error) throw new Error("Falha ao consultar agentes.");
    const agents = data.map((agent) => ({
      id: agent.id,
      name: agent.name,
      enabled: agent.enabled,
      instructions:
        "instructions" in agent && typeof agent.instructions === "string" ? agent.instructions : "",
      rules: "rules" in agent && typeof agent.rules === "string" ? agent.rules : "",
      tone: "tone" in agent && typeof agent.tone === "string" ? agent.tone : "",
    }));
    content = <Agents tenant={tenant} agents={agents} canEdit={canEdit} result={resultado} />;
  } else if (section === "conhecimento") {
    content = <Knowledge tenant={tenant} canEdit={canEdit} search={await searchParams} />;
  } else if (section === "gestao") {
    const { resultado } = await searchParams;
    content = <Gestao tenant={tenant} canEdit={canEdit} result={resultado} />;
  } else if (section === "protocolo") {
    const { resultado } = await searchParams;
    content = <Protocolo tenant={tenant} canEdit={canEdit} result={resultado} />;
  } else if (section === "central") {
    content = <Central tenant={tenant} search={await searchParams} />;
  } else if (section === "integracoes") {
    const { resultado } = await searchParams;
    content = <Integrations tenant={tenant} canEdit={canEdit} result={resultado} />;
  } else {
    const { items, modules } = await loadDashboardRecords(supabase, tenant, canEdit);
    content = (
      <div className="grid gap-6">
        <Records items={items} empty="Nenhum registro cadastrado." />
        <section className="grid gap-3" aria-labelledby="modulos-empresa">
          <h2 id="modulos-empresa" className="text-xl font-semibold">
            Módulos da plataforma Winp
          </h2>
          <Records items={modules} empty="Nenhum módulo configurado." />
        </section>
      </div>
    );
  }

  return (
    <Panel
      company={company.data.name}
      section={section}
      base={`/empresa/${tenant}`}
      session={
        <>
          <p className="muted mb-2">{canEdit ? "Admin da empresa" : "Atendente"}</p>
          <Link href="/empresa">Voltar às empresas</Link>
        </>
      }
    >
      {content}
    </Panel>
  );
}

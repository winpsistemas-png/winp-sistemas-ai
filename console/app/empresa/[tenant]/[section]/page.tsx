import Link from "next/link";
import { notFound } from "next/navigation";
import { requireSession, isUuid } from "@/lib/access";
import { getVisibleSections, isSection } from "@/lib/sections";
import {
  agendaSorrisoUrl,
  isModuleEnabled,
  isModuleStatus,
  isPlatformModuleKey,
  moduleOrder,
  moduleStatuses,
  platformModules,
  type ModuleStatus,
  type PlatformModuleKey,
} from "@/lib/modules";
import { isSegmentSlug, segmentTemplates } from "@/lib/segment-templates";
import { signOut } from "@/app/login/actions";
import { Panel, Records } from "@/app/panel";
import { Agents } from "@/app/empresa/agents";
import { Central } from "@/app/empresa/central";
import { Clientes } from "@/app/empresa/clientes";
import { Documentos } from "@/app/empresa/documentos";
import { Financeiro } from "@/app/empresa/financeiro";
import { Gestao } from "@/app/empresa/gestao";
import { Integrations } from "@/app/empresa/integrations";
import { Knowledge } from "@/app/empresa/knowledge";
import { CerebroView, ConteudoView, EstoqueView } from "@/app/empresa/modulos-views";
import { Protocolo } from "@/app/empresa/protocolo";

async function loadDashboardRecords(
  supabase: Awaited<ReturnType<typeof requireSession>>["supabase"],
  tenant: string,
  canViewUsage: boolean,
  modulesMap: Map<PlatformModuleKey, ModuleStatus>,
) {
  const [contactsCount, total, human, openInvoices, usageRows] = await Promise.all([
    supabase.from("contacts").select("id", { count: "exact", head: true }).eq("tenant_id", tenant),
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
      .from("invoices")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", tenant)
      .in("status", ["open", "overdue"]),
    canViewUsage
      ? supabase
          .from("usage")
          .select("metric,quantity")
          .eq("tenant_id", tenant)
          .order("created_at", { ascending: false })
          .limit(500)
      : null,
  ]);

  if (contactsCount.error || total.error || human.error) {
    throw new Error("Falha ao consultar dados do painel.");
  }

  const items: { title: string; detail: string; href?: string; external?: boolean }[] = [
    {
      title: String(contactsCount.count ?? 0),
      detail: "Clientes salvos no CRM (atendimento 24h)",
      href: `/empresa/${tenant}/clientes?aba=base`,
    },
    {
      title: String(total.count ?? 0),
      detail: "Conversas no Atendimento 24h",
      href: `/empresa/${tenant}/clientes?aba=atendimento`,
    },
    {
      title: String(human.count ?? 0),
      detail: "Aguardando / em atendimento humano",
      href: `/empresa/${tenant}/clientes?aba=atendimento&status=human`,
    },
    {
      title: String(openInvoices.error ? 0 : (openInvoices.count ?? 0)),
      detail: "Faturas em aberto / vencidas (2ª via automática)",
      href: `/empresa/${tenant}/financeiro`,
    },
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
    const tokens =
      (totals.get("openai_input_tokens") ?? 0) + (totals.get("openai_output_tokens") ?? 0);
    items.push(
      { title: String(outbound), detail: "Mensagens WhatsApp enviadas (amostra recente)" },
      { title: String(tokens), detail: "Tokens OpenAI registrados" },
    );
  }

  const modules = moduleOrder
    .filter((key) => key !== "gestao")
    .filter((key) => isModuleEnabled(modulesMap.get(key)))
    .map((key) => {
      const status = modulesMap.get(key) ?? "disabled";
      let href: string | undefined;
      let external = false;
      if (key === "atendimento") href = `/empresa/${tenant}/clientes?aba=atendimento`;
      else if (key === "financeiro") href = `/empresa/${tenant}/financeiro`;
      else if (key === "estoque" || key === "vendas" || key === "vitrine")
        href = `/empresa/${tenant}/estoque`;
      else if (key === "contabilidade") href = `/empresa/${tenant}/documentos`;
      else if (key === "redes_sociais") href = `/empresa/${tenant}/conteudo`;
      else if (key === "agenda") {
        href = agendaSorrisoUrl;
        external = true;
      }
      return {
        title: platformModules[key].name,
        detail: `${moduleStatuses[status]} · ${platformModules[key].summary}`,
        href,
        external,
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
    aba?: string;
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
  const [membership, company, allMemberships, platformAdmin, moduleRows] = await Promise.all([
    supabase
      .from("memberships")
      .select("role")
      .eq("tenant_id", tenant)
      .eq("user_id", userId)
      .maybeSingle(),
    supabase.from("tenants").select("name,segment_slug").eq("id", tenant).maybeSingle(),
    supabase.from("memberships").select("tenant_id").eq("user_id", userId),
    supabase.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle(),
    supabase.from("tenant_modules").select("module_key,status").eq("tenant_id", tenant),
  ]);
  if (
    membership.error ||
    company.error ||
    allMemberships.error ||
    platformAdmin.error ||
    moduleRows.error
  ) {
    throw new Error("Falha ao verificar acesso à empresa.");
  }
  if (!membership.data || !company.data) notFound();

  const canSwitchCompanies = Boolean(platformAdmin.data) || (allMemberships.data?.length ?? 0) > 1;
  const canEdit = membership.data.role === "company_admin";

  const modulesMap = new Map<PlatformModuleKey, ModuleStatus>();
  const enabledSet = new Set<PlatformModuleKey>();
  for (const row of moduleRows.data ?? []) {
    if (isPlatformModuleKey(row.module_key) && isModuleStatus(row.status)) {
      modulesMap.set(row.module_key, row.status);
      if (isModuleEnabled(row.status)) enabledSet.add(row.module_key);
    }
  }
  const visibleSections = getVisibleSections(enabledSet);
  const segKey = isSegmentSlug(company.data.segment_slug)
    ? company.data.segment_slug
    : "personalizado";
  const segmentLabel = segmentTemplates[segKey].name;

  const query = await searchParams;
  let content: React.ReactNode;

  if (section === "clientes") {
    content = <Clientes tenant={tenant} canEdit={canEdit} search={query} />;
  } else if (section === "cerebro") {
    content = <CerebroView tenant={tenant} canEdit={canEdit} result={query.resultado} />;
  } else if (section === "financeiro") {
    content = <Financeiro tenant={tenant} canEdit={canEdit} result={query.resultado} />;
  } else if (section === "estoque") {
    content = <EstoqueView tenant={tenant} canEdit={canEdit} result={query.resultado} />;
  } else if (section === "documentos") {
    content = <Documentos tenant={tenant} canEdit={canEdit} result={query.resultado} />;
  } else if (section === "conteudo") {
    content = <ConteudoView tenant={tenant} canEdit={canEdit} result={query.resultado} />;
  } else if (section === "configuracoes" || section === "integracoes") {
    content = <Integrations tenant={tenant} canEdit={canEdit} result={query.resultado} />;
  } else if (section === "central") {
    content = <Central tenant={tenant} search={query} />;
  } else if (section === "protocolo") {
    content = <Protocolo tenant={tenant} canEdit={canEdit} result={query.resultado} />;
  } else if (section === "gestao") {
    content = <Gestao tenant={tenant} canEdit={canEdit} result={query.resultado} />;
  } else if (section === "agentes") {
    const table = supabase.from("agents");
    const agentQuery = canEdit
      ? table.select("id,name,instructions,rules,tone,enabled")
      : table.select("id,name,enabled");
    const { data, error } = await agentQuery
      .eq("tenant_id", tenant)
      .order("created_at")
      .order("id");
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
    content = <Agents tenant={tenant} agents={agents} canEdit={canEdit} result={query.resultado} />;
  } else if (section === "conhecimento") {
    content = <Knowledge tenant={tenant} canEdit={canEdit} search={query} />;
  } else {
    const { items, modules } = await loadDashboardRecords(supabase, tenant, canEdit, modulesMap);
    content = (
      <div className="grid gap-6">
        <Records items={items} empty="Nenhum registro cadastrado." />
        <section className="grid gap-3" aria-labelledby="modulos-empresa">
          <h2 id="modulos-empresa" className="text-xl font-semibold">
            Áreas ativas nesta empresa ({segmentLabel})
          </h2>
          <Records
            items={modules}
            empty="Nenhum módulo ativo nesta sala. Solicite ativação ao administrador."
          />
        </section>
      </div>
    );
  }

  return (
    <Panel
      company={company.data.name}
      segmentLabel={segmentLabel}
      section={section}
      visibleSections={visibleSections}
      base={`/empresa/${tenant}`}
      session={
        <div className="grid gap-2">
          <p className="muted">{canEdit ? "Admin da empresa" : "Atendente"}</p>
          {canSwitchCompanies && <Link href="/empresa">Trocar de empresa</Link>}
          <form action={signOut}>
            <button type="submit">Sair</button>
          </form>
        </div>
      }
    >
      {content}
    </Panel>
  );
}

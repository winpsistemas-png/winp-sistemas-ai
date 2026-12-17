import Link from "next/link";
import { notFound } from "next/navigation";
import { getVisibleSections, isSection, type Section } from "@/lib/sections";
import {
  isSegmentSlug,
  segmentTemplateOrder,
  segmentTemplates,
  type SegmentTemplateSpec,
} from "@/lib/segment-templates";
import { Panel, Records } from "@/app/panel";

const demoCompanies: Record<SegmentTemplateSpec["slug"], string> = {
  contabilidade: "LUCOF Contabilidade (Demo)",
  saude: "Clínica LUCOF Saúde (Demo)",
  oficina: "Oficina LUCOF Auto (Demo)",
  comercio: "Loja LUCOF Comércio (Demo)",
  farmacia: "Farmácia LUCOF (Demo)",
  personalizado: "LUCOF Empresa (Demo)",
};

function buildDemoRecords(
  slug: SegmentTemplateSpec["slug"],
): Record<Section, { title: string; detail: string }[]> {
  const tpl = segmentTemplates[slug];
  const isContab = slug === "contabilidade";
  const isSaude = slug === "saude";
  const isOficina = slug === "oficina";

  return {
    dashboard: [
      {
        title: "18 clientes",
        detail: `Salvos no CRM (${tpl.name}) com atendimento 24h no WhatsApp`,
      },
      { title: "R$ 12.400,00", detail: "Saldo realizado fictício · Financeiro" },
      { title: "2 faturas", detail: "Em aberto · 2ª via automática por código (R$ 0 de IA)" },
      {
        title: isContab ? "5 obrigações" : isOficina ? "7 ordens" : "1 conversa",
        detail: isContab
          ? "Documentos mensais pendentes de envio"
          : isOficina
            ? "Revisões e orçamentos em andamento"
            : "Em atendimento humano na Central",
      },
    ],
    cerebro: [
      {
        title: `Cérebro IA · ${tpl.name}`,
        detail: `Atua apenas nos módulos liberados: ${tpl.modules.join(", ")}.`,
      },
      {
        title: "Economia de IA (Código Primeiro)",
        detail: "Faturas, 2ª via e horários rodam 100% por programação sem gastar tokens.",
      },
    ],
    clientes: [
      { title: "Base de Clientes (CRM)", detail: "Cadastro com WhatsApp, CPF/CNPJ e histórico" },
      {
        title: "Atendimento ao Cliente 24h",
        detail: isSaude
          ? "Triagem clínica 4 níveis + plantão + bloqueio de prescrição pela IA"
          : isContab
            ? "2ª via de honorários por código + dúvidas fiscais encaminhadas ao contador"
            : "Atendimento 24h no WhatsApp da empresa com protocolo da área",
      },
    ],
    financeiro: [
      { title: "R$ 12.400,00", detail: "Saldo realizado fictício" },
      {
        title: isContab ? "HON-2026-12" : "FAT-2026-001",
        detail: "Fatura demonstrativa com consulta e 2ª via automática por WhatsApp",
      },
    ],
    estoque: [
      {
        title: isOficina ? "42 peças" : "24 produtos",
        detail: "Catálogo demonstrativo com SKU e alerta de estoque mínimo",
      },
    ],
    documentos: [
      { title: "Extrato Bancário · 12/2026", detail: "Pendente · solicitado ao cliente" },
      { title: "Notas Fiscais · 12/2026", detail: "Recebido · aguardando aprovação" },
    ],
    conteudo: [{ title: "Instagram · Post", detail: "Rascunho demonstrativo de marketing" }],
    configuracoes: [
      { title: "WhatsApp Cloud API", detail: "Sem conexão no modo demonstração" },
      { title: "Brevo & Cron 5 min", detail: "Alertas de plantão e escalonamento automático" },
    ],
    gestao: [
      { title: "R$ 12.400,00", detail: "Saldo fictício demonstrativo · Financeiro" },
      { title: tpl.name, detail: `Módulos ativos: ${tpl.modules.join(", ")}` },
    ],
    protocolo: [
      {
        title: `Protocolo · ${tpl.name}`,
        detail: `Emergência de referência: ${tpl.emergencyServiceName} (${tpl.emergencyServicePhone})`,
      },
      {
        title: "Termos bloqueados na IA",
        detail: tpl.prohibitedTerms.length
          ? tpl.prohibitedTerms.join(", ")
          : "Configurável pelo profissional responsável",
      },
    ],
    central: [
      { title: "Contato de teste 01", detail: "🟢 Normal · Respondido por código (2ª via)" },
      { title: "Contato de teste 02", detail: "🟠 Urgente · Plantão acionado" },
    ],
    agentes: [{ title: `Assistente ${tpl.name}`, detail: "Demonstração" }],
    conhecimento: [
      { title: "FAQ de treinamento", detail: "Documento fictício para testar a navegação" },
    ],
    integracoes: [
      { title: "WhatsApp", detail: "Sem conexão" },
      { title: "OpenAI", detail: "Sem conexão" },
    ],
  };
}

export default async function DemoPage({
  params,
  searchParams,
}: {
  params: Promise<{ section: string }>;
  searchParams: Promise<{ segmento?: string }>;
}) {
  const [{ section }, { segmento }] = await Promise.all([params, searchParams]);
  if (!isSection(section)) notFound();

  const slug: SegmentTemplateSpec["slug"] = isSegmentSlug(segmento) ? segmento : "comercio";
  const tpl = segmentTemplates[slug];
  const visibleSections = getVisibleSections(new Set(tpl.modules));
  const records = buildDemoRecords(slug);

  return (
    <Panel
      company={demoCompanies[slug]}
      segmentLabel={`Amostra · ${tpl.name}`}
      section={section}
      visibleSections={visibleSections}
      base="/demo"
      querySuffix={`?segmento=${slug}`}
      demo
      session={<Link href="/login">Acesso da equipe</Link>}
    >
      <div className="grid gap-5">
        <section className="panel grid gap-2 p-4 text-sm" aria-label="Escolher segmento da amostra">
          <p className="font-semibold">
            Simule o painel por segmento (veja o menu lateral mudar ao vivo):
          </p>
          <div className="flex flex-wrap gap-2">
            {segmentTemplateOrder.map((key) => {
              const active = key === slug;
              return (
                <Link
                  key={key}
                  href={`/demo/dashboard?segmento=${key}`}
                  aria-current={active ? "page" : undefined}
                  className={`rounded-lg px-3 py-1.5 ${
                    active ? "panel font-semibold" : "muted hover:underline"
                  }`}
                >
                  {segmentTemplates[key].name}
                </Link>
              );
            })}
          </div>
          <p className="muted text-xs">{tpl.description}</p>
        </section>
        <Records items={records[section]} empty="Nenhum registro." />
      </div>
    </Panel>
  );
}

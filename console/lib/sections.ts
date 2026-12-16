import type { PlatformModuleKey } from "./modules.ts";

export const sections = {
  dashboard: { title: "Visão Geral", description: "Resumo executivo da sua empresa" },
  cerebro: {
    title: "Cérebro IA",
    description: "Assistente de gestão empresarial com propostas confirmáveis pelo dono",
  },
  clientes: {
    title: "Clientes",
    description: "Base de clientes (CRM) e Atendimento ao Cliente 24h (Winp Atendimento)",
  },
  financeiro: {
    title: "Financeiro & Faturas",
    description: "Fluxo de caixa, contas a pagar/receber e faturas com 2ª via automática",
  },
  estoque: {
    title: "Produtos & Estoque",
    description: "Catálogo de produtos, SKU, preços e alertas de estoque mínimo",
  },
  documentos: {
    title: "Documentos & Obrigações",
    description: "Solicitações de documentos, competências e pendências de clientes",
  },
  conteudo: {
    title: "Marketing & Conteúdo",
    description: "Rascunhos e planejamento de publicações por canal",
  },
  configuracoes: {
    title: "Configurações",
    description: "Canais de WhatsApp, integrações e ajustes da empresa",
  },
  // Rotas legadas mantidas para retrocompatibilidade
  central: {
    title: "Atendimento ao Cliente 24h",
    description: "Conversas de WhatsApp, triagem e atendimento humano",
  },
  protocolo: {
    title: "Protocolo & Plantão",
    description: "Especialização da área em 4 níveis, termos proibidos e plantão 24h",
  },
  gestao: {
    title: "Gestão & Cérebro IA",
    description: "Resumo de gestão e propostas da IA com confirmação humana",
  },
  agentes: { title: "Agentes IA", description: "Agentes de IA da empresa" },
  conhecimento: { title: "Conhecimento", description: "Conteúdo confirmado para atendimento" },
  integracoes: { title: "Integrações", description: "Canais WhatsApp e serviços da empresa" },
} as const;

export type Section = keyof typeof sections;

export type PrimarySection =
  | "dashboard"
  | "cerebro"
  | "clientes"
  | "financeiro"
  | "estoque"
  | "documentos"
  | "conteudo"
  | "configuracoes";

export const primaryNavOrder: PrimarySection[] = [
  "dashboard",
  "cerebro",
  "clientes",
  "financeiro",
  "estoque",
  "documentos",
  "conteudo",
  "configuracoes",
];

export const sectionRequiredModule: Partial<Record<PrimarySection, PlatformModuleKey>> = {
  estoque: "estoque",
  documentos: "contabilidade",
  conteudo: "redes_sociais",
};

export function getVisibleSections(enabledModules: Set<PlatformModuleKey>): PrimarySection[] {
  return primaryNavOrder.filter((key) => {
    const req = sectionRequiredModule[key];
    return !req || enabledModules.has(req);
  });
}

export function isSection(value: string): value is Section {
  return Object.hasOwn(sections, value);
}

export const platformModules = {
  atendimento: {
    name: "Comunicação & Atendimento IA",
    category: "Comunicação",
    summary: "WhatsApp oficial, triagem em 4 níveis, base de conhecimento e transferência humana",
  },
  agenda: {
    name: "Agenda",
    category: "Comunicação",
    summary: "Horários, profissionais, confirmação e Google Calendar",
  },
  financeiro: {
    name: "Financeiro",
    category: "Gestão",
    summary: "Lançamentos a pagar e receber, saldo realizado e saldo previsto",
  },
  estoque: {
    name: "Produtos & Estoque",
    category: "Gestão",
    summary: "Catálogo de produtos, SKU, preços, custos e alertas de estoque mínimo",
  },
  vendas: {
    name: "Vendas",
    category: "Gestão",
    summary: "Registro comercial integrado ao estoque e ao financeiro",
  },
  vitrine: {
    name: "Vitrine",
    category: "Gestão",
    summary: "Exibição de produtos ativos da empresa",
  },
  redes_sociais: {
    name: "Conteúdo & Redes",
    category: "Gestão",
    summary: "Rascunhos e planejamento de publicações por canal",
  },
  gestao: {
    name: "Gestão (legado)",
    category: "Expansão",
    summary: "Marcador geral de gestão empresarial da versão anterior",
  },
  contabilidade: {
    name: "Contabilidade",
    category: "Expansão",
    summary: "Rotinas contábeis, obrigações e portal de documentos",
  },
} as const;

export type PlatformModuleKey = keyof typeof platformModules;

export const moduleOrder: PlatformModuleKey[] = [
  "atendimento",
  "agenda",
  "financeiro",
  "estoque",
  "vendas",
  "vitrine",
  "redes_sociais",
  "contabilidade",
  "gestao",
];

export const moduleStatuses = {
  disabled: "Desabilitado",
  pilot: "Em piloto",
  active: "Ativo",
} as const;

export type ModuleStatus = keyof typeof moduleStatuses;

export function isPlatformModuleKey(value: unknown): value is PlatformModuleKey {
  return typeof value === "string" && Object.hasOwn(platformModules, value);
}

export function isModuleStatus(value: unknown): value is ModuleStatus {
  return typeof value === "string" && Object.hasOwn(moduleStatuses, value);
}

export function isModuleEnabled(status: ModuleStatus | undefined): boolean {
  return status === "active" || status === "pilot";
}

export const agendaSorrisoUrl = "https://agenda.winp.com.br";

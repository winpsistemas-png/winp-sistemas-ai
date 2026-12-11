export const sections = {
  dashboard: { title: "Dashboard", description: "Visão geral do atendimento" },
  central: { title: "Central", description: "Conversas e histórico de atendimento" },
  agentes: { title: "Agentes", description: "Agentes de IA da empresa" },
  conhecimento: { title: "Conhecimento", description: "Conteúdo disponível para atendimento" },
  integracoes: { title: "Integrações", description: "Canais e serviços da empresa" },
} as const;

export type Section = keyof typeof sections;

export function isSection(value: string): value is Section {
  return Object.hasOwn(sections, value);
}

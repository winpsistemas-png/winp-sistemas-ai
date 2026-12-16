export const sections = {
  dashboard: { title: "Dashboard", description: "Visão geral da sala modular da empresa" },
  gestao: {
    title: "Gestão & Cérebro IA",
    description: "Financeiro, estoque, conteúdo e propostas da IA com confirmação humana",
  },
  protocolo: {
    title: "Protocolo & Plantão",
    description: "Especialização da área em 4 níveis, termos proibidos e plantão 24h",
  },
  central: { title: "Central", description: "Conversas e histórico de atendimento" },
  agentes: { title: "Agentes", description: "Agentes de IA da empresa" },
  conhecimento: { title: "Conhecimento", description: "Conteúdo confirmado para atendimento" },
  integracoes: { title: "Integrações", description: "Canais e serviços da empresa" },
} as const;

export type Section = keyof typeof sections;

export function isSection(value: string): value is Section {
  return Object.hasOwn(sections, value);
}

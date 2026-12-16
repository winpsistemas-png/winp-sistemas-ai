import Link from "next/link";
import { notFound } from "next/navigation";
import { isSection, type Section } from "@/lib/sections";
import { Panel, Records } from "@/app/panel";

const conversations = [
  { title: "Contato de teste 01", detail: "Aguardando triagem · WhatsApp" },
  { title: "Contato de teste 02", detail: "Em atendimento humano · WhatsApp" },
];

const records: Record<Section, { title: string; detail: string }[]> = {
  dashboard: [
    { title: "18 clientes", detail: "Salvos no CRM com atendimento 24h" },
    { title: "R$ 12.400,00", detail: "Saldo realizado fictício · Financeiro" },
    { title: "2 faturas", detail: "Em aberto · 2ª via automática sem custo de IA" },
    { title: "1 conversa", detail: "Em atendimento humano" },
  ],
  cerebro: [
    {
      title: "Assistente de Gestão",
      detail: "Analisa os módulos ativos e prepara propostas para confirmação humana",
    },
    {
      title: "Economia de IA",
      detail: "Faturas, horários e status rodam por programação pura (R$ 0 de IA)",
    },
  ],
  clientes: [
    { title: "Base de Clientes (CRM)", detail: "Cadastro com WhatsApp, CPF/CNPJ e histórico" },
    {
      title: "Atendimento ao Cliente 24h",
      detail: "Sub-área responsável pelo WhatsApp 24h, protocolo 4 níveis e plantão",
    },
  ],
  financeiro: [
    { title: "R$ 12.400,00", detail: "Saldo realizado fictício" },
    { title: "FAT-2026-001", detail: "Fatura exemplo com 2ª via automática por WhatsApp" },
  ],
  estoque: [{ title: "24 produtos", detail: "Catálogo demonstrativo com alerta de mínimo" }],
  documentos: [{ title: "Extrato 12/2026", detail: "Exemplo de obrigação / documento pendente" }],
  conteudo: [{ title: "Instagram · Post", detail: "Rascunho demonstrativo de marketing" }],
  configuracoes: [
    { title: "WhatsApp Cloud API", detail: "Sem conexão no modo demonstração" },
    { title: "OpenAI", detail: "Sem conexão no modo demonstração" },
  ],
  gestao: [
    { title: "R$ 12.400,00", detail: "Saldo fictício demonstrativo · Financeiro" },
    { title: "24 produtos", detail: "Catálogo demonstrativo · Estoque" },
  ],
  protocolo: [
    {
      title: "Segmento demonstrativo",
      detail: "Triagem em 4 níveis (Normal, Moderado, Urgente e Emergência)",
    },
    { title: "Plantão 24h", detail: "Contato principal e secundário com escalonamento automático" },
  ],
  central: conversations,
  agentes: [{ title: "Assistente piloto", detail: "Desabilitado" }],
  conhecimento: [
    { title: "FAQ de treinamento", detail: "Documento fictício para testar a navegação" },
  ],
  integracoes: [
    { title: "WhatsApp", detail: "Sem conexão" },
    { title: "OpenAI", detail: "Sem conexão" },
  ],
};

export default async function DemoPage({ params }: { params: Promise<{ section: string }> }) {
  const { section } = await params;
  if (!isSection(section)) notFound();

  return (
    <Panel
      company="LUCOF"
      segmentLabel="Demonstração completa"
      section={section}
      base="/demo"
      demo
      session={<Link href="/login">Acesso da equipe</Link>}
    >
      <Records items={records[section]} empty="Nenhum registro." />
    </Panel>
  );
}

import Link from "next/link";
import { notFound } from "next/navigation";
import { isSection } from "@/lib/sections";
import { Panel, Records } from "@/app/panel";

const conversations = [
  { title: "Contato de teste 01", detail: "Aguardando triagem · WhatsApp" },
  { title: "Contato de teste 02", detail: "Em atendimento humano · WhatsApp" },
];
const records = {
  dashboard: [
    { title: String(conversations.length), detail: "Conversas fictícias" },
    { title: "1", detail: "Em atendimento humano" },
  ],
  gestao: [
    { title: "R$ 12.400,00", detail: "Saldo fictício demonstrativo · Financeiro" },
    { title: "24 produtos", detail: "Catálogo demonstrativo · Estoque" },
    {
      title: "Propostas da IA",
      detail: "Alterações sugeridas passam por confirmação humana antes de gravar",
    },
  ],
  protocolo: [
    {
      title: "Segmento demonstrativo",
      detail: "Triagem em 4 níveis (Normal, Moderado, Urgente e Emergência)",
    },
    {
      title: "Plantão 24h",
      detail: "Contato principal e secundário com escalonamento automático",
    },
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
      section={section}
      base="/demo"
      demo
      session={<Link href="/login">Acesso da equipe</Link>}
    >
      <Records items={records[section]} empty="Nenhum registro." />
    </Panel>
  );
}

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

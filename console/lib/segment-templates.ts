import type { PlatformModuleKey } from "./modules.ts";

export interface SegmentTemplateSpec {
  slug: "saude" | "oficina" | "comercio" | "farmacia" | "contabilidade" | "personalizado";
  name: string;
  description: string;
  modules: PlatformModuleKey[];
  emergencyServiceName: string;
  emergencyServicePhone: string;
  normalGuidance: string;
  moderateGuidance: string;
  urgentGuidance: string;
  emergencyGuidance: string;
  prohibitedTerms: string[];
}

export const segmentTemplates: Record<SegmentTemplateSpec["slug"], SegmentTemplateSpec> = {
  saude: {
    slug: "saude",
    name: "Saúde / Clínica",
    description:
      "Clínicas, consultórios e serviços de saúde com triagem segura, agenda e financeiro.",
    modules: ["atendimento", "agenda", "financeiro"],
    emergencyServiceName: "SAMU 192 / Pronto-Socorro",
    emergencyServicePhone: "192",
    normalGuidance:
      "Responder dúvidas administrativas, horários, serviços e preços confirmados na base; auxiliar no agendamento sem inventar disponibilidade.",
    moderateGuidance:
      "Acolher o relato de desconforto leve/moderado, passar apenas orientações gerais aprovadas pelo responsável técnico, oferecer avaliação e acionar o contato secundário.",
    urgentGuidance:
      "Identificar dor intensa, trauma ou sinal de alerta, orientar avaliação urgente imediata e acionar o responsável principal com escalonamento automático.",
    emergencyGuidance:
      "Orientar imediatamente a buscar atendimento de emergência ou ligar para o SAMU 192 sem aguardar resposta da clínica; notificar responsáveis em paralelo.",
    prohibitedTerms: [
      "diagnostico",
      "prescricao",
      "antibiotico",
      "ibuprofeno",
      "paracetamol",
      "dipirona",
      "amoxicilina",
      "receitar",
      "tome",
    ],
  },
  oficina: {
    slug: "oficina",
    name: "Oficina / Serviços Técnicos",
    description:
      "Oficinas mecânicas, manutenção e assistência técnica com agenda, estoque, vendas e plantão.",
    modules: ["atendimento", "agenda", "financeiro", "estoque", "vendas"],
    emergencyServiceName: "Corpo de Bombeiros 193 / Guincho de plantão",
    emergencyServicePhone: "193",
    normalGuidance:
      "Informar serviços, horários, prazos médios cadastrados e coletar dados do veículo/equipamento para agendamento ou avaliação.",
    moderateGuidance:
      "Passar orientações básicas de segurança aprovadas pelo responsável técnico, agendar vistoria e avisar o contato secundário.",
    urgentGuidance:
      "Orientar a interromper o uso em caso de pane crítica ou superaquecimento e acionar o contato principal de plantão/guincho.",
    emergencyGuidance:
      "Orientar afastamento imediato em caso de risco de incêndio, vazamento grave de combustível ou acidente e acionar Bombeiros 193 / 190.",
    prohibitedTerms: [
      "garantia total sem vistoria",
      "diagnostico definitivo sem ver",
      "pode rodar tranquilo com freio falhando",
    ],
  },
  comercio: {
    slug: "comercio",
    name: "Comércio / Loja",
    description:
      "Lojas e operações comerciais com atendimento, catálogo/estoque, vendas, vitrine, financeiro e conteúdo.",
    modules: ["atendimento", "financeiro", "estoque", "vendas", "vitrine", "redes_sociais"],
    emergencyServiceName: "Suporte gerencial / Emergência 190",
    emergencyServicePhone: "190",
    normalGuidance:
      "Responder sobre produtos, preços confirmados, formas de pagamento, trocas e horários de funcionamento.",
    moderateGuidance:
      "Registrar ocorrências de pedido, entrega ou troca fora do padrão e notificar o contato secundário da loja.",
    urgentGuidance:
      "Encaminhar reclamações críticas, falhas graves de entrega ou risco operacional diretamente ao gerente principal.",
    emergencyGuidance:
      "Em situações de risco físico ou segurança na loja, orientar acionar autoridades locais (190/193) imediatamente e avisar o responsável.",
    prohibitedTerms: ["desconto garantido sem aprovacao", "entrega garantida hoje sem consultar"],
  },
  farmacia: {
    slug: "farmacia",
    name: "Farmácia",
    description:
      "Farmácias e drogarias com controle de estoque, vendas, vitrine, financeiro e atendimento orientado.",
    modules: ["atendimento", "financeiro", "estoque", "vendas", "vitrine"],
    emergencyServiceName: "SAMU 192 / Centro de Intoxicações",
    emergencyServicePhone: "192",
    normalGuidance:
      "Informar horários, endereço, entrega e disponibilidade cadastrada de itens não restritos.",
    moderateGuidance:
      "Encaminhar dúvidas sobre uso de medicamentos ou interações ao farmacêutico de plantão secundário.",
    urgentGuidance:
      "Orientar contato imediato com o farmacêutico responsável em caso de reação adversa ou dúvida crítica.",
    emergencyGuidance:
      "Em sinais de reação alérgica grave, intoxicação ou falta de ar, orientar SAMU 192 imediatamente sem aguardar resposta.",
    prohibitedTerms: [
      "diagnostico",
      "pode tomar sem receita",
      "substitua o medicamento sem medico",
      "prescrevo",
    ],
  },
  contabilidade: {
    slug: "contabilidade",
    name: "Contabilidade / Escritório",
    description:
      "Escritórios contábeis e consultorias com CRM, Atendimento 24h, Financeiro/Faturas e Documentos & Obrigações (sem estoque).",
    modules: ["atendimento", "financeiro", "contabilidade"],
    emergencyServiceName: "Suporte prioritário do contador responsável",
    emergencyServicePhone: "190",
    normalGuidance:
      "Informar horários, documentos solicitados, prazos cadastrados e consultar faturas/2ª via diretamente no sistema sem inventar valores fiscais.",
    moderateGuidance:
      "Registrar dúvidas fiscais, tributárias ou de folha e acionar o analista secundário do escritório.",
    urgentGuidance:
      "Acionar o contador responsável principal em caso de prazo fiscal vencendo hoje, fiscalização ou bloqueio urgente.",
    emergencyGuidance:
      "Em situações de risco físico ou incidente grave de segurança, orientar acionar autoridades locais imediatamente e avisar o sócio responsável.",
    prohibitedTerms: ["isencao garantida sem analise", "nao precisa pagar imposto", "pode sonegar"],
  },
  personalizado: {
    slug: "personalizado",
    name: "Personalizado",
    description: "Configuração modular livre para empresas de qualquer segmento.",
    modules: ["atendimento", "financeiro"],
    emergencyServiceName: "Serviços de emergência (192 / 193 / 190)",
    emergencyServicePhone: "192",
    normalGuidance:
      "Responder exclusivamente com base nas informações confirmadas da empresa e encaminhar solicitações fora da base para a equipe.",
    moderateGuidance:
      "Registrar demanda que exige análise especializada e notificar o contato secundário.",
    urgentGuidance:
      "Acionar o contato principal com prioridade alta quando houver impacto operacional crítico.",
    emergencyGuidance:
      "Orientar busca imediata por serviços oficiais de emergência em caso de risco grave a pessoas ou patrimônio.",
    prohibitedTerms: [],
  },
};

export const segmentTemplateOrder: SegmentTemplateSpec["slug"][] = [
  "contabilidade",
  "saude",
  "oficina",
  "comercio",
  "farmacia",
  "personalizado",
];

export function isSegmentSlug(value: unknown): value is SegmentTemplateSpec["slug"] {
  return typeof value === "string" && Object.hasOwn(segmentTemplates, value);
}

export function parseProhibitedTerms(raw: string): string[] {
  const seen = new Set<string>();
  const terms: string[] = [];
  for (const part of raw.split(/[\n,;]+/)) {
    const cleaned = part.trim().slice(0, 80);
    if (!cleaned) continue;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    terms.push(cleaned);
    if (terms.length >= 40) break;
  }
  return terms;
}

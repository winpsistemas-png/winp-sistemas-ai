import type { PlatformModuleKey } from "./modules.ts";

export type BrainActionKind = "product" | "ledger" | "content";

export const actionRequiredModule: Record<BrainActionKind, PlatformModuleKey> = {
  product: "estoque",
  ledger: "financeiro",
  content: "redes_sociais",
};

export interface BrainBusinessSnapshot {
  tenantName: string;
  segmentSlug: string;
  activeModules: PlatformModuleKey[];
  financeSummary?: {
    paidIncomeCents: number;
    paidExpenseCents: number;
    pendingReceivableCents: number;
    pendingPayableCents: number;
  };
  productsSummary?: Array<{
    name: string;
    sku: string;
    priceCents: number;
    stock: number;
    minStock: number;
  }>;
  contentSummary?: Array<{
    channel: string;
    title: string;
    status: string;
  }>;
}

export interface ProposedBrainAction {
  kind: BrainActionKind;
  summary: string;
  payload: Record<string, unknown>;
}

export type BrainAiResult =
  | {
      kind: "ok";
      reply: string;
      proposal: ProposedBrainAction | null;
    }
  | {
      kind: "unavailable";
      reply: string;
      reason: string;
    };

export const defaultBrainModel = "gpt-5.4-mini";

const systemInstructions = [
  "Você é o Cérebro de Gestão Empresarial da Winp Sistemas AI, respondendo em português do Brasil.",
  "Use exclusivamente os dados reais presentes no resumo da sala modular do JSON de entrada. Nunca invente valores, saldo bancário, vendas, estoque ou integrações não conectadas.",
  "Não emita notas fiscais, não movimente contas bancárias e não publique em redes sociais.",
  "Se o administrador pedir para cadastrar um produto, lançamento financeiro ou rascunho de conteúdo E o módulo correspondente estiver listado em activeModules, retorne action_kind com o tipo apropriado, action_summary curto e action_payload_json com um JSON válido para confirmação humana no painel.",
  "Valores monetários em action_payload_json devem ser centavos inteiros (price_cents, cost_cents, amount_cents). Datas devem estar no formato AAAA-MM-DD.",
  "Se não houver alteração a propor ou o módulo não estiver ativo na sala, retorne action_kind='none', action_summary='' e action_payload_json='{}'.",
].join(" ");

function validateProposal(
  kind: string,
  summary: string,
  payloadJson: string,
  activeModules: PlatformModuleKey[],
): ProposedBrainAction | null {
  if (kind !== "product" && kind !== "ledger" && kind !== "content") return null;
  const required = actionRequiredModule[kind];
  if (!activeModules.includes(required)) return null;

  let raw: unknown;
  try {
    raw = JSON.parse(payloadJson);
  } catch {
    return null;
  }
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const data = raw as Record<string, unknown>;
  const cleanSummary = summary.trim().slice(0, 240);
  if (!cleanSummary) return null;

  if (kind === "product") {
    const name = typeof data.name === "string" ? data.name.trim().slice(0, 120) : "";
    const sku = typeof data.sku === "string" ? data.sku.trim().slice(0, 50) : "";
    const priceCents = Number(data.price_cents);
    const costCents = data.cost_cents === undefined ? 0 : Number(data.cost_cents);
    const stock = data.stock === undefined ? 0 : Number(data.stock);
    const minStock = data.min_stock === undefined ? 0 : Number(data.min_stock);
    if (
      !name ||
      !sku ||
      !Number.isSafeInteger(priceCents) ||
      priceCents < 0 ||
      priceCents > 100000000 ||
      !Number.isSafeInteger(costCents) ||
      costCents < 0 ||
      costCents > 100000000 ||
      !Number.isSafeInteger(stock) ||
      stock < 0 ||
      stock > 1000000 ||
      !Number.isSafeInteger(minStock) ||
      minStock < 0 ||
      minStock > 1000000
    ) {
      return null;
    }
    return {
      kind,
      summary: cleanSummary,
      payload: {
        name,
        sku,
        description:
          typeof data.description === "string" ? data.description.trim().slice(0, 2000) : "",
        price_cents: priceCents,
        cost_cents: costCents,
        stock,
        min_stock: minStock,
      },
    };
  }

  if (kind === "ledger") {
    const entryType = data.entry_type;
    const description =
      typeof data.description === "string" ? data.description.trim().slice(0, 200) : "";
    const category =
      typeof data.category === "string" && data.category.trim()
        ? data.category.trim().slice(0, 60)
        : "Geral";
    const amountCents = Number(data.amount_cents);
    const dueDate = typeof data.due_date === "string" ? data.due_date.trim() : "";
    if (
      (entryType !== "income" && entryType !== "expense") ||
      !description ||
      !Number.isSafeInteger(amountCents) ||
      amountCents < 1 ||
      amountCents > 100000000 ||
      !/^\d{4}-\d{2}-\d{2}$/.test(dueDate)
    ) {
      return null;
    }
    return {
      kind,
      summary: cleanSummary,
      payload: {
        entry_type: entryType,
        category,
        description,
        amount_cents: amountCents,
        due_date: dueDate,
        paid: data.paid === true,
      },
    };
  }

  const allowedChannels = ["Instagram", "Facebook", "LinkedIn", "TikTok", "Site", "Outro"];
  const channel =
    typeof data.channel === "string" && allowedChannels.includes(data.channel)
      ? data.channel
      : "Instagram";
  const title = typeof data.title === "string" ? data.title.trim().slice(0, 160) : "";
  const body = typeof data.body === "string" ? data.body.trim().slice(0, 10000) : "";
  const status = data.status === "planned" ? "planned" : "draft";
  if (!title || !body) return null;

  return {
    kind,
    summary: cleanSummary,
    payload: { channel, title, body, status },
  };
}

function parseOutput(payload: unknown): {
  reply: string;
  action_kind: string;
  action_summary: string;
  action_payload_json: string;
} | null {
  if (
    !payload ||
    typeof payload !== "object" ||
    (payload as { status?: unknown }).status !== "completed" ||
    !Array.isArray((payload as { output?: unknown }).output)
  ) {
    return null;
  }
  const output = (payload as { output: Array<Record<string, unknown>> }).output;
  const messages = output.filter((item) => item?.type === "message" && item?.role === "assistant");
  if (messages.length !== 1 || messages[0].status !== "completed") return null;
  const content = messages[0].content;
  if (
    !Array.isArray(content) ||
    content.length !== 1 ||
    content[0]?.type !== "output_text" ||
    typeof content[0].text !== "string"
  ) {
    return null;
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(content[0].text);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== "object") return null;
  const obj = parsed as Record<string, unknown>;
  if (
    typeof obj.reply !== "string" ||
    typeof obj.action_kind !== "string" ||
    typeof obj.action_summary !== "string" ||
    typeof obj.action_payload_json !== "string"
  ) {
    return null;
  }
  return {
    reply: obj.reply.trim().slice(0, 2000),
    action_kind: obj.action_kind,
    action_summary: obj.action_summary,
    action_payload_json: obj.action_payload_json,
  };
}

export async function runBrainAssistant(input: {
  apiKey: string;
  model?: string;
  prompt: string;
  snapshot: BrainBusinessSnapshot;
  transport?: typeof fetch;
}): Promise<BrainAiResult> {
  const apiKey = input.apiKey.trim();
  const prompt = input.prompt.trim().slice(0, 1200);
  if (!prompt) {
    return {
      kind: "unavailable",
      reply: "Digite uma pergunta ou instrução para o Cérebro de Gestão.",
      reason: "empty_prompt",
    };
  }
  if (!apiKey) {
    return {
      kind: "unavailable",
      reply:
        "A IA de Gestão aguarda configuração de OPENAI_API_KEY no ambiente. Você pode cadastrar e aprovar registros manualmente no painel.",
      reason: "openai_unconfigured",
    };
  }

  const transport = input.transport ?? fetch;
  try {
    const response = await transport("https://api.openai.com/v1/responses", {
      method: "POST",
      headers: {
        authorization: `Bearer ${apiKey}`,
        "content-type": "application/json",
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        model: input.model?.trim() || defaultBrainModel,
        store: false,
        max_output_tokens: 450,
        instructions: systemInstructions,
        input: JSON.stringify({
          prompt,
          sala: input.snapshot,
        }),
        text: {
          format: {
            type: "json_schema",
            name: "winp_brain_response",
            strict: true,
            schema: {
              type: "object",
              properties: {
                reply: { type: "string" },
                action_kind: { type: "string", enum: ["none", "product", "ledger", "content"] },
                action_summary: { type: "string" },
                action_payload_json: { type: "string" },
              },
              required: ["reply", "action_kind", "action_summary", "action_payload_json"],
              additionalProperties: false,
            },
          },
        },
      }),
    });

    if (!response.ok) {
      return {
        kind: "unavailable",
        reply: "A IA de Gestão está temporariamente indisponível. Tente novamente em instantes.",
        reason: `openai_http_${response.status}`,
      };
    }

    const parsed = parseOutput(await response.json());
    if (!parsed || !parsed.reply) {
      return {
        kind: "unavailable",
        reply: "Não foi possível interpretar a resposta da IA de Gestão.",
        reason: "invalid_response",
      };
    }

    const proposal = validateProposal(
      parsed.action_kind,
      parsed.action_summary,
      parsed.action_payload_json,
      input.snapshot.activeModules,
    );

    return {
      kind: "ok",
      reply: parsed.reply,
      proposal,
    };
  } catch {
    return {
      kind: "unavailable",
      reply: "Falha de comunicação com o provedor de IA. Nenhuma alteração foi aplicada.",
      reason: "transport_error",
    };
  }
}

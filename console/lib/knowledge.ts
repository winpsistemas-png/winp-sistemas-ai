export const knowledgeKinds = { faq: "FAQ", catalog: "Catálogo", price: "Preço" } as const;
export type KnowledgeKind = keyof typeof knowledgeKinds;
export type KnowledgeEntry = {
  id: string;
  title: string;
  body: string;
  kind: KnowledgeKind;
  price_cents: number | null;
};

export const knowledgeLimits = { title: 160, body: 4000 } as const;

export function isKnowledgeKind(value: unknown): value is KnowledgeKind {
  return typeof value === "string" && Object.hasOwn(knowledgeKinds, value);
}

export function parseKnowledge(form: FormData): Omit<KnowledgeEntry, "id"> | null {
  const title = form.get("title");
  const body = form.get("body");
  const kind = form.get("kind");
  const price = form.get("price");
  if (typeof title !== "string" || typeof body !== "string" || !isKnowledgeKind(kind)) return null;

  const name = title.trim();
  const content = body.trim();
  if (!name || name.length > knowledgeLimits.title || content.length > knowledgeLimits.body)
    return null;

  if (kind !== "price") {
    return content ? { title: name, body: content, kind, price_cents: null } : null;
  }

  const amount =
    typeof price === "string" ? /^(\d{1,7})(?:[,.](\d{1,2}))?$/.exec(price.trim()) : null;
  if (!amount) return null;
  const cents = Number(amount[1]) * 100 + Number((amount[2] ?? "").padEnd(2, "0"));
  return { title: name, body: content, kind, price_cents: cents };
}

export const formatKnowledgePrice = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

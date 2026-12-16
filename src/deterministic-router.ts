export interface CustomerInvoiceRecord {
  reference_code: string;
  description: string;
  amount_cents: number;
  due_date: string;
  status: "open" | "overdue" | "paid" | "cancelled";
  payment_link?: string;
  barcode?: string;
}

export interface DeterministicMatch {
  intent: "invoice_lookup" | "business_hours";
  reply: string;
  tokensSaved: true;
}

const brl = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
});

function normalize(text: string): string {
  return text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim();
}

const invoicePattern =
  /\b(fatura|faturas|boleto|boletos|2a via|segunda via|cobranca|mensalidade|pix para pagar)\b/;
const hoursPattern = /\b(horario|horarios|que horas abre|que horas fecha|funcionamento|atendem)\b/;

export function tryDeterministicReply(input: {
  tenantName: string;
  customerMessage: string;
  businessHours?: string | null;
  openInvoices?: CustomerInvoiceRecord[];
}): DeterministicMatch | null {
  const normalized = normalize(input.customerMessage);
  if (!normalized) return null;

  if (invoicePattern.test(normalized)) {
    const invoices = (input.openInvoices ?? []).filter(
      (item) => item.status === "open" || item.status === "overdue",
    );
    if (!invoices.length) {
      return {
        intent: "invoice_lookup",
        reply: `Consultei seu cadastro na ${input.tenantName} e não encontrei faturas em aberto ou vencidas vinculadas a este número no momento.`,
        tokensSaved: true,
      };
    }

    const lines = invoices.slice(0, 3).map((inv) => {
      const value = brl.format(inv.amount_cents / 100);
      const statusLabel = inv.status === "overdue" ? "Vencida" : "Em aberto";
      const parts = [
        `• ${inv.reference_code} — ${inv.description}: ${value} (venc. ${inv.due_date}, ${statusLabel})`,
      ];
      if (inv.payment_link?.trim()) parts.push(`Link: ${inv.payment_link.trim()}`);
      if (inv.barcode?.trim()) parts.push(`Código: ${inv.barcode.trim()}`);
      return parts.join(" | ");
    });

    return {
      intent: "invoice_lookup",
      reply: `Encontrei ${invoices.length === 1 ? "1 fatura" : `${invoices.length} faturas`} no seu cadastro da ${input.tenantName}:\n${lines.join("\n")}`,
      tokensSaved: true,
    };
  }

  if (hoursPattern.test(normalized) && input.businessHours?.trim()) {
    return {
      intent: "business_hours",
      reply: `O horário de atendimento da ${input.tenantName} é: ${input.businessHours.trim()}.`,
      tokensSaved: true,
    };
  }

  return null;
}

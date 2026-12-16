import { requireSession } from "@/lib/access";
import { isSegmentSlug, segmentTemplateOrder, segmentTemplates } from "@/lib/segment-templates";
import { loadTemplateIntoProtocol, saveProtocol } from "./protocolo-actions";

export async function Protocolo({
  tenant,
  canEdit,
  result,
}: {
  tenant: string;
  canEdit: boolean;
  result?: string;
}) {
  const { supabase } = await requireSession();
  const [{ data: company }, { data: protocol, error }] = await Promise.all([
    supabase.from("tenants").select("segment_slug").eq("id", tenant).maybeSingle(),
    supabase
      .from("tenant_protocols")
      .select(
        "segment_slug,business_hours,timezone,primary_contact_name,primary_contact_phone,primary_contact_email,secondary_contact_name,secondary_contact_phone,secondary_contact_email,escalation_timeout_minutes,emergency_service_name,emergency_service_phone,normal_guidance,moderate_guidance,urgent_guidance,emergency_guidance,prohibited_terms,approved_by_name,approved_at",
      )
      .eq("tenant_id", tenant)
      .maybeSingle(),
  ]);

  if (error) throw new Error("Falha ao consultar protocolo da empresa.");

  const rawSlug = protocol?.segment_slug ?? company?.segment_slug ?? "personalizado";
  const slug = isSegmentSlug(rawSlug) ? rawSlug : "personalizado";
  const defaults = segmentTemplates[slug];

  const current = {
    segment_slug: slug,
    business_hours: protocol?.business_hours ?? "Segunda a sexta, 8h às 18h",
    timezone: protocol?.timezone ?? "America/Sao_Paulo",
    primary_contact_name: protocol?.primary_contact_name ?? "",
    primary_contact_phone: protocol?.primary_contact_phone ?? "",
    primary_contact_email: protocol?.primary_contact_email ?? "",
    secondary_contact_name: protocol?.secondary_contact_name ?? "",
    secondary_contact_phone: protocol?.secondary_contact_phone ?? "",
    secondary_contact_email: protocol?.secondary_contact_email ?? "",
    escalation_timeout_minutes: protocol?.escalation_timeout_minutes ?? 15,
    emergency_service_name: protocol?.emergency_service_name ?? defaults.emergencyServiceName,
    emergency_service_phone: protocol?.emergency_service_phone ?? defaults.emergencyServicePhone,
    normal_guidance: protocol?.normal_guidance ?? defaults.normalGuidance,
    moderate_guidance: protocol?.moderate_guidance ?? defaults.moderateGuidance,
    urgent_guidance: protocol?.urgent_guidance ?? defaults.urgentGuidance,
    emergency_guidance: protocol?.emergency_guidance ?? defaults.emergencyGuidance,
    prohibited_terms: protocol?.prohibited_terms ?? defaults.prohibitedTerms,
    approved_by_name: protocol?.approved_by_name ?? "",
    approved_at: protocol?.approved_at ?? null,
  };

  return (
    <div className="grid max-w-4xl gap-5">
      {result === "salvo" && <p role="status">Protocolo e plantão atualizados.</p>}
      {result === "template" && (
        <p role="status">
          Template do segmento carregado. Revise com o profissional da área e marque como aprovado.
        </p>
      )}
      {result === "invalido" && <p role="alert">Confira os dados do protocolo antes de salvar.</p>}
      {result === "erro" && <p role="alert">Falha ao salvar protocolo. Tente novamente.</p>}

      <section className="panel grid gap-3 p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 className="text-lg font-semibold">Segmento ativo: {defaults.name}</h2>
          <span className="muted text-sm">
            {current.approved_at
              ? `Aprovado por ${current.approved_by_name}`
              : "Aguardando revisão/aprovação do profissional da área"}
          </span>
        </div>
        <p className="muted text-sm">{defaults.description}</p>
        {canEdit && (
          <form
            action={loadTemplateIntoProtocol.bind(null, tenant)}
            className="flex flex-wrap items-end gap-3 border-t pt-3"
          >
            <label className="grid gap-1 text-sm">
              Pré-preencher protocolo com template de segmento
              <select name="segment_slug" defaultValue={slug}>
                {segmentTemplateOrder.map((key) => (
                  <option key={key} value={key}>
                    {segmentTemplates[key].name}
                  </option>
                ))}
              </select>
            </label>
            <button type="submit">Carregar template no protocolo</button>
          </form>
        )}
      </section>

      {canEdit ? (
        <form action={saveProtocol.bind(null, tenant)} className="panel grid gap-4 p-5">
          <input type="hidden" name="segment_slug" value={slug} />
          <h2 className="text-lg font-semibold">Horário, Plantão 24h e Escalonamento</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="grid gap-1">
              Horário de funcionamento
              <input name="business_hours" maxLength={300} defaultValue={current.business_hours} />
            </label>
            <label className="grid gap-1">
              Prazo de escalonamento (minutos)
              <input
                name="escalation_timeout_minutes"
                type="number"
                min={1}
                max={240}
                defaultValue={current.escalation_timeout_minutes}
              />
            </label>
          </div>
          <input type="hidden" name="timezone" value={current.timezone} />

          <div className="grid gap-3 border-t pt-3 sm:grid-cols-3">
            <label className="grid gap-1">
              Plantão principal (nome)
              <input
                name="primary_contact_name"
                maxLength={120}
                defaultValue={current.primary_contact_name}
              />
            </label>
            <label className="grid gap-1">
              Telefone principal
              <input
                name="primary_contact_phone"
                maxLength={30}
                defaultValue={current.primary_contact_phone}
              />
            </label>
            <label className="grid gap-1">
              E-mail principal
              <input
                name="primary_contact_email"
                type="email"
                maxLength={254}
                defaultValue={current.primary_contact_email}
              />
            </label>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <label className="grid gap-1">
              Plantão secundário (nome)
              <input
                name="secondary_contact_name"
                maxLength={120}
                defaultValue={current.secondary_contact_name}
              />
            </label>
            <label className="grid gap-1">
              Telefone secundário
              <input
                name="secondary_contact_phone"
                maxLength={30}
                defaultValue={current.secondary_contact_phone}
              />
            </label>
            <label className="grid gap-1">
              E-mail secundário
              <input
                name="secondary_contact_email"
                type="email"
                maxLength={254}
                defaultValue={current.secondary_contact_email}
              />
            </label>
          </div>

          <div className="grid gap-3 border-t pt-3 sm:grid-cols-2">
            <label className="grid gap-1">
              Serviço de emergência de referência
              <input
                name="emergency_service_name"
                maxLength={160}
                defaultValue={current.emergency_service_name}
              />
            </label>
            <label className="grid gap-1">
              Telefone de emergência
              <input
                name="emergency_service_phone"
                maxLength={30}
                defaultValue={current.emergency_service_phone}
              />
            </label>
          </div>

          <h2 className="border-t pt-3 text-lg font-semibold">
            Triagem em 4 níveis e limites da IA
          </h2>
          <label className="grid gap-1">
            Nível 1 — Normal (atendimento autônomo)
            <textarea
              name="normal_guidance"
              rows={2}
              maxLength={2000}
              defaultValue={current.normal_guidance}
            />
          </label>
          <label className="grid gap-1">
            Nível 2 — Moderado (orientação aprovada + contato secundário)
            <textarea
              name="moderate_guidance"
              rows={2}
              maxLength={2000}
              defaultValue={current.moderate_guidance}
            />
          </label>
          <label className="grid gap-1">
            Nível 3 — Urgente (orientação rápida + contato principal com escalonamento)
            <textarea
              name="urgent_guidance"
              rows={2}
              maxLength={2000}
              defaultValue={current.urgent_guidance}
            />
          </label>
          <label className="grid gap-1">
            Nível 4 — Emergência extrema (orientação imediata sem esperar + aviso paralelo)
            <textarea
              name="emergency_guidance"
              rows={2}
              maxLength={2000}
              defaultValue={current.emergency_guidance}
            />
          </label>
          <label className="grid gap-1">
            Termos proibidos para a IA (separados por vírgula ou quebra de linha)
            <textarea
              name="prohibited_terms"
              rows={2}
              maxLength={2000}
              defaultValue={current.prohibited_terms.join(", ")}
            />
          </label>

          <div className="grid gap-3 border-t pt-3 sm:grid-cols-2">
            <label className="grid gap-1">
              Profissional responsável pela aprovação
              <input
                name="approved_by_name"
                maxLength={120}
                defaultValue={current.approved_by_name}
                placeholder="Ex.: Dra. Ana Silva (CRO/CRM/CREA...)"
              />
            </label>
            <label className="flex items-center gap-2 self-end pb-2 text-sm">
              <input
                name="mark_approved"
                type="checkbox"
                defaultChecked={Boolean(current.approved_at)}
              />
              Protocolo revisado e aprovado pelo profissional
            </label>
          </div>

          <button type="submit" className="justify-self-start">
            Salvar protocolo e plantão
          </button>
        </form>
      ) : (
        <section className="panel grid gap-3 p-5 text-sm">
          <p>
            <strong>Horário:</strong> {current.business_hours}
          </p>
          <p>
            <strong>Plantão principal:</strong> {current.primary_contact_name || "Não informado"}
          </p>
          <p>
            <strong>Plantão secundário:</strong> {current.secondary_contact_name || "Não informado"}
          </p>
          <p>
            <strong>Emergência de referência:</strong> {current.emergency_service_name} (
            {current.emergency_service_phone})
          </p>
        </section>
      )}
    </div>
  );
}

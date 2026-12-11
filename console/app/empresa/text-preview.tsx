"use client";

import { useActionState } from "react";
import { knowledgeKinds, knowledgeLimits } from "@/lib/knowledge";
import { questionLimit, type TextPreviewState } from "@/lib/text-preview-state";
import { previewText } from "./text-preview-action";

const descriptions: Record<TextPreviewState["status"], string> = {
  idle: "",
  invalid: "Confira o agente e os campos da consulta.",
  missing: "Nenhuma fonte confirmada corresponde a esta consulta.",
  unconfigured: "OpenAI ainda não configurada neste ambiente.",
  limited: "O limite diário de respostas deste ambiente para a empresa foi atingido.",
  unavailable: "A geração está indisponível no momento.",
  handoff: "A fonte disponível não responde à pergunta.",
  answer: "Resposta com OpenAI",
};

export function TextPreview({
  tenant,
  agents,
}: {
  tenant: string;
  agents: { id: string; name: string; enabled: boolean }[];
}) {
  const [result, action, pending] = useActionState<TextPreviewState, FormData>(
    previewText.bind(null, tenant),
    { status: "idle", history: [] },
  );

  return (
    <section className="panel grid gap-3 p-5" aria-labelledby="teste-textual">
      <h2 id="teste-textual" className="font-semibold">
        Testar resposta textual
      </h2>
      {!agents.length ? (
        <p>Cadastre um agente para testar a resposta.</p>
      ) : (
        <>
          <p className="muted text-sm">
            Teste interno com dados fictícios. Agentes desabilitados ficam disponíveis para prévia.
          </p>
          <form action={action} className="grid gap-3">
            <div className="grid gap-1">
              <label htmlFor="previa-agente">Agente da prévia</label>
              <select id="previa-agente" name="agent" required>
                {agents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name}
                    {agent.enabled ? "" : " (desabilitado)"}
                  </option>
                ))}
              </select>
            </div>
            <div className="grid gap-1">
              <label htmlFor="previa-tipo">Tipo da fonte</label>
              <select id="previa-tipo" name="kind">
                {Object.entries(knowledgeKinds).map(([value, label]) => (
                  <option value={value} key={value}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
            <label className="grid gap-1">
              Título da fonte
              <input name="title" required maxLength={knowledgeLimits.title} />
            </label>
            <div className="grid gap-1">
              <label htmlFor="previa-pergunta">Pergunta</label>
              <textarea
                id="previa-pergunta"
                name="question"
                required
                maxLength={questionLimit}
                rows={3}
              />
            </div>
            <button type="submit" className="justify-self-start" disabled={pending}>
              {pending ? "Consultando…" : "Testar resposta"}
            </button>
          </form>
          {result.status !== "idle" && (
            <div role="status" className="grid gap-1">
              <p className="font-semibold">{descriptions[result.status]}</p>
              {result.text && <p className="whitespace-pre-wrap break-words">{result.text}</p>}
              {result.sourceTitle && <p className="muted text-sm">Fonte: {result.sourceTitle}</p>}
            </div>
          )}
        </>
      )}
    </section>
  );
}

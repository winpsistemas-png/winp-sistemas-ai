"use client";

import { useActionState } from "react";
import { askBrainAssistant, type BrainAssistantState } from "./gestao-actions";

const initialState: BrainAssistantState = {
  status: "idle",
  reply: "",
  proposalCreated: false,
};

export function BrainAssistant({ tenant }: { tenant: string }) {
  const [state, formAction, pending] = useActionState(
    askBrainAssistant.bind(null, tenant),
    initialState,
  );

  return (
    <section className="panel grid gap-3 p-5" aria-labelledby="cerebro-ia-gestao">
      <div>
        <h2 id="cerebro-ia-gestao" className="text-lg font-semibold">
          Assistente IA de Gestão
        </h2>
        <p className="muted text-sm">
          Consulta apenas os módulos ativos nesta sala e cria propostas pendentes para sua aprovação
          antes de alterar qualquer registro.
        </p>
      </div>
      <form action={formAction} className="grid gap-3">
        <label className="grid gap-1">
          Pergunta ou solicitação de gestão
          <textarea
            name="prompt"
            rows={3}
            required
            maxLength={1200}
            placeholder="Ex.: Qual o saldo atual? Ou: prepare o cadastro do produto Filtro de Óleo SKU FIL-01 por R$ 45,00 com 10 unidades."
          />
        </label>
        <button type="submit" disabled={pending} className="justify-self-start">
          {pending ? "Consultando Cérebro IA..." : "Consultar Cérebro IA"}
        </button>
      </form>
      {state.reply && (
        <div
          role={state.status === "unavailable" ? "alert" : "status"}
          className="border-t pt-3 text-sm"
        >
          <p className="whitespace-pre-wrap">{state.reply}</p>
          {state.proposalCreated && (
            <p className="mt-2 font-semibold">
              Proposta adicionada à fila de confirmação abaixo. Revise antes de aprovar.
            </p>
          )}
        </div>
      )}
    </section>
  );
}

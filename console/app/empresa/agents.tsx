import { agentFields, type AgentConfig } from "@/lib/agent-fields";
import { saveAgent } from "./agent-actions";

type Agent = AgentConfig & { id: string };

function AgentForm({ tenant, agent }: { tenant: string; agent?: Agent }) {
  return (
    <form action={saveAgent.bind(null, tenant, agent?.id ?? null)} className="grid gap-3">
      <label className="grid gap-1">
        {agentFields.name.label}
        <input name="name" required maxLength={agentFields.name.max} defaultValue={agent?.name} />
      </label>
      <div className="grid gap-1">
        <label htmlFor={`instructions-${agent?.id ?? "new"}`}>
          {agentFields.instructions.label}
        </label>
        <textarea
          id={`instructions-${agent?.id ?? "new"}`}
          name="instructions"
          rows={4}
          maxLength={agentFields.instructions.max}
          defaultValue={agent?.instructions}
        />
      </div>
      <div className="grid gap-1">
        <label htmlFor={`rules-${agent?.id ?? "new"}`}>{agentFields.rules.label}</label>
        <textarea
          id={`rules-${agent?.id ?? "new"}`}
          name="rules"
          rows={3}
          maxLength={agentFields.rules.max}
          defaultValue={agent?.rules}
        />
      </div>
      <label className="grid gap-1">
        {agentFields.tone.label}
        <input name="tone" maxLength={agentFields.tone.max} defaultValue={agent?.tone} />
      </label>
      <label className="flex items-center gap-2">
        <input name="enabled" type="checkbox" defaultChecked={agent?.enabled ?? false} />
        Agente habilitado
      </label>
      <button className="justify-self-start" type="submit">
        {agent ? "Salvar alterações" : "Criar agente"}
      </button>
    </form>
  );
}

export function Agents({
  tenant,
  agents,
  canEdit,
  result,
}: {
  tenant: string;
  agents: Agent[];
  canEdit: boolean;
  result?: string;
}) {
  return (
    <div className="grid max-w-3xl gap-4">
      {result === "salvo" && <p role="status">Configuração salva.</p>}
      {result === "invalido" && <p role="alert">Preencha o nome e confira o tamanho dos campos.</p>}
      {result === "erro" && <p role="alert">Falha ao salvar a configuração. Tente novamente.</p>}
      {canEdit && (
        <details className="panel p-5">
          <summary className="mb-3 cursor-pointer font-semibold">Novo agente</summary>
          <AgentForm tenant={tenant} />
        </details>
      )}
      {!agents.length && <p className="panel muted p-5">Nenhum agente cadastrado.</p>}
      {agents.map((agent) => (
        <article key={agent.id} className="panel min-w-0 break-words p-5">
          <h2 className="text-lg font-semibold">{agent.name}</h2>
          <p className="muted text-sm">{agent.enabled ? "Habilitado" : "Desabilitado"}</p>
          {canEdit && (
            <details className="mt-3">
              <summary className="mb-3 cursor-pointer">Editar configuração</summary>
              <AgentForm tenant={tenant} agent={agent} />
            </details>
          )}
        </article>
      ))}
    </div>
  );
}

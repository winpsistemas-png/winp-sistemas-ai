import Link from "next/link";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/access";
import {
  agendaSorrisoUrl,
  isModuleStatus,
  isPlatformModuleKey,
  moduleOrder,
  moduleStatuses,
  platformModules,
  type ModuleStatus,
  type PlatformModuleKey,
} from "@/lib/modules";
import { isSegmentSlug, segmentTemplateOrder, segmentTemplates } from "@/lib/segment-templates";
import { signOut } from "@/app/login/actions";
import { applySegmentTemplate, updateTenantModule } from "@/app/empresa/module-actions";
import { provisionCompany } from "@/app/empresa/provision-action";

export default async function Companies({
  searchParams,
}: {
  searchParams: Promise<{ erro?: string; criada?: string; modulo?: string; template?: string }>;
}) {
  const [{ supabase, userId }, { erro, criada, modulo, template }] = await Promise.all([
    requireSession(),
    searchParams,
  ]);
  const [directory, memberships, platform, modulesQuery] = await Promise.all([
    supabase.from("tenants").select("id,name,code,segment_slug").order("name"),
    supabase.from("memberships").select("tenant_id,role").eq("user_id", userId),
    supabase.from("platform_admins").select("user_id").eq("user_id", userId).maybeSingle(),
    supabase.from("tenant_modules").select("tenant_id,module_key,status"),
  ]);
  if (directory.error || memberships.error || platform.error || modulesQuery.error)
    throw new Error("Falha ao consultar empresas.");

  if (!platform.data && memberships.data.length === 1) {
    redirect(`/empresa/${memberships.data[0].tenant_id}/dashboard`);
  }

  const roles = new Map(memberships.data.map((item) => [item.tenant_id, item.role]));
  const modulesByTenant = new Map<string, Map<PlatformModuleKey, ModuleStatus>>();
  for (const row of modulesQuery.data ?? []) {
    if (!isPlatformModuleKey(row.module_key) || !isModuleStatus(row.status)) continue;
    let map = modulesByTenant.get(row.tenant_id);
    if (!map) {
      map = new Map();
      modulesByTenant.set(row.tenant_id, map);
    }
    map.set(row.module_key, row.status);
  }

  return (
    <main className="mx-auto max-w-2xl p-5 pt-14">
      <h1 className="mb-1 text-3xl font-bold">Empresas</h1>
      <p className="muted mb-4 text-sm">
        Núcleo multiempresa Winp Sistemas AI · cada empresa ativa seus módulos no mesmo painel.
      </p>
      {platform.data && <p className="muted mb-3">Super admin · Diretório de empresas</p>}
      <ul className="mb-4 grid gap-3">
        {directory.data.map(({ id, name, code, segment_slug }) => {
          const tenantModules = modulesByTenant.get(id);
          const segmentKey = isSegmentSlug(segment_slug) ? segment_slug : "personalizado";
          const activeSummary = moduleOrder
            .map((key) => {
              const status = tenantModules?.get(key) ?? "disabled";
              return status === "disabled"
                ? null
                : `${platformModules[key].name} (${moduleStatuses[status]})`;
            })
            .filter(Boolean)
            .join(" · ");

          return (
            <li key={id} className="panel grid gap-2 p-4">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  {roles.has(id) ? (
                    <Link href={`/empresa/${id}/dashboard`} className="font-semibold">
                      {name}
                    </Link>
                  ) : (
                    <span className="font-semibold">{name}</span>
                  )}
                  {code && <span className="muted ml-2 text-xs">({code})</span>}
                  <span className="muted ml-2 text-xs">· {segmentTemplates[segmentKey].name}</span>
                </div>
                <span className="muted text-xs">{activeSummary || "Nenhum módulo habilitado"}</span>
              </div>

              {platform.data && (
                <details className="border-t pt-2 text-sm">
                  <summary className="cursor-pointer font-medium">
                    Gerenciar sala modular e segmento
                  </summary>
                  <form
                    action={applySegmentTemplate.bind(null, id)}
                    className="mt-3 flex flex-wrap items-end justify-between gap-2 border-b pb-3"
                  >
                    <label className="grid gap-1">
                      <span className="font-medium">Aplicar template de segmento</span>
                      <span className="muted text-xs">
                        Configura automaticamente os módulos da sala e o protocolo inicial da área.
                      </span>
                      <select name="template" defaultValue={segmentKey}>
                        {segmentTemplateOrder.map((tplKey) => (
                          <option key={tplKey} value={tplKey}>
                            {segmentTemplates[tplKey].name}
                          </option>
                        ))}
                      </select>
                    </label>
                    <button type="submit">Aplicar template</button>
                  </form>
                  <div className="mt-3 grid gap-2">
                    {moduleOrder.map((key) => {
                      const currentStatus = tenantModules?.get(key) ?? "disabled";
                      return (
                        <form
                          key={key}
                          action={updateTenantModule.bind(null, id)}
                          className="flex flex-wrap items-center justify-between gap-2"
                        >
                          <input type="hidden" name="module" value={key} />
                          <div>
                            <p className="font-medium">{platformModules[key].name}</p>
                            <p className="muted text-xs">{platformModules[key].summary}</p>
                          </div>
                          <div className="flex items-center gap-2">
                            <select
                              aria-label={`Situação do módulo ${platformModules[key].name}`}
                              name="status"
                              defaultValue={currentStatus}
                            >
                              {Object.entries(moduleStatuses).map(([statusKey, statusLabel]) => (
                                <option key={statusKey} value={statusKey}>
                                  {statusLabel}
                                </option>
                              ))}
                            </select>
                            <button type="submit">Salvar</button>
                          </div>
                        </form>
                      );
                    })}
                  </div>
                </details>
              )}
            </li>
          );
        })}
      </ul>
      {!directory.data.length && (
        <p className="mb-4">Sua conta ainda não está vinculada a uma empresa.</p>
      )}
      {platform.data && (
        <section className="panel mb-5 p-5" aria-labelledby="new-company">
          <h2 id="new-company" className="mb-2 text-xl font-semibold">
            Cadastrar empresa
          </h2>
          <p className="muted mb-4 text-sm">
            O responsável precisa ter acesso criado e e-mail confirmado antes do cadastro. A empresa
            inicia com o módulo Atendimento IA em piloto.
          </p>
          <form action={provisionCompany} className="grid gap-3">
            <label>
              Nome da empresa
              <input name="name" required minLength={2} maxLength={120} placeholder="Ex.: Winp" />
            </label>
            <label>
              Código único
              <input
                name="code"
                required
                minLength={2}
                maxLength={40}
                pattern="[a-z0-9][a-z0-9-]{1,39}"
                placeholder="Ex.: winp"
              />
            </label>
            <label>
              E-mail do responsável
              <input
                name="email"
                type="email"
                required
                maxLength={254}
                placeholder="responsavel@empresa.com.br"
              />
            </label>
            <button type="submit">Criar empresa e vincular responsável</button>
          </form>
        </section>
      )}
      {erro === "dados" && <p role="alert">Revise os dados da empresa.</p>}
      {erro === "cadastro" && (
        <p role="alert">
          Não foi possível cadastrar. Confira o código e o acesso confirmado do responsável.
        </p>
      )}
      {erro === "modulo" && (
        <p role="alert">Não foi possível atualizar o módulo da empresa. Tente novamente.</p>
      )}
      {erro === "template" && (
        <p role="alert">Não foi possível aplicar o template de segmento. Tente novamente.</p>
      )}
      {criada === "1" && (
        <p role="status">Empresa cadastrada. O responsável já pode entrar no painel.</p>
      )}
      {modulo === "1" && <p role="status">Módulo da empresa atualizado.</p>}
      {template === "1" && (
        <p role="status">Template de segmento aplicado à sala modular da empresa.</p>
      )}
      {erro === "saida" && <p role="alert">Falha ao encerrar a sessão. Tente novamente.</p>}
      <section className="panel mb-4 flex flex-wrap items-center justify-between gap-2 p-4 text-sm">
        <div>
          <p className="font-semibold">Agenda Sorriso (serviço separado)</p>
          <p className="muted text-xs">
            Acesso externo à operação odontológica independente em agenda.winp.com.br.
          </p>
        </div>
        <a href={agendaSorrisoUrl} target="_blank" rel="noreferrer">
          Abrir Agenda Sorriso ↗
        </a>
      </section>
      <form action={signOut}>
        <button type="submit">Sair</button>
      </form>
    </main>
  );
}

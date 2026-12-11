export const platformModules = {
  atendimento: {
    name: "Atendimento IA",
    summary: "WhatsApp, base de conhecimento, agentes e transferência humana",
  },
  agenda: {
    name: "Agenda",
    summary: "Horários, confirmação e Google Calendar (próxima fase modular)",
  },
  gestao: {
    name: "Gestão",
    summary: "Operação comercial e acompanhamento empresarial (próxima fase modular)",
  },
  contabilidade: {
    name: "Contabilidade",
    summary: "Rotinas contábeis, obrigações e portal de documentos (próxima fase modular)",
  },
} as const;

export type PlatformModuleKey = keyof typeof platformModules;

export const moduleOrder: PlatformModuleKey[] = [
  "atendimento",
  "agenda",
  "gestao",
  "contabilidade",
];

export const moduleStatuses = {
  disabled: "Desabilitado",
  pilot: "Em piloto",
  active: "Ativo",
} as const;

export type ModuleStatus = keyof typeof moduleStatuses;

export function isPlatformModuleKey(value: unknown): value is PlatformModuleKey {
  return typeof value === "string" && Object.hasOwn(platformModules, value);
}

export function isModuleStatus(value: unknown): value is ModuleStatus {
  return typeof value === "string" && Object.hasOwn(moduleStatuses, value);
}

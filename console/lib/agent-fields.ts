export const agentFields = {
  name: { label: "Nome", max: 120 },
  instructions: { label: "Instruções", max: 12000 },
  rules: { label: "Regras", max: 8000 },
  tone: { label: "Tom", max: 160 },
} as const;

export type AgentConfig = Record<keyof typeof agentFields, string> & { enabled: boolean };

export function parseAgent(form: FormData): AgentConfig | null {
  const fields = Object.keys(agentFields) as (keyof typeof agentFields)[];
  const values = {
    name: "",
    instructions: "",
    rules: "",
    tone: "",
    enabled: form.get("enabled") === "on",
  };
  for (const key of fields) {
    const value = form.get(key);
    if (typeof value !== "string" || value.trim().length > agentFields[key].max) return null;
    values[key] = value.trim();
  }
  return values.name ? values : null;
}

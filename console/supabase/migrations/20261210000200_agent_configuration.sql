alter table public.agents
  add constraint agents_name_length check (char_length(btrim(name)) between 1 and 120) not valid,
  add constraint agents_instructions_length check (char_length(instructions) <= 12000) not valid,
  add constraint agents_rules_length check (char_length(rules) <= 8000) not valid,
  add constraint agents_tone_length check (char_length(tone) <= 160) not valid;

grant insert (tenant_id, name, instructions, rules, tone, enabled),
  update (name, instructions, rules, tone, enabled)
  on public.agents to authenticated;

create policy agents_admin_insert on public.agents for insert to authenticated
with check (winp_private.tenant_role_for(tenant_id) = 'company_admin');

create policy agents_admin_update on public.agents for update to authenticated
using (winp_private.tenant_role_for(tenant_id) = 'company_admin')
with check (winp_private.tenant_role_for(tenant_id) = 'company_admin');

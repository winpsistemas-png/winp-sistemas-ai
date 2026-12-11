-- Execute no projeto de desenvolvimento depois da migration.
-- Substitua os três UUIDs pelos IDs dos usuários fictícios criados no Supabase Auth.
begin;

do $$
declare
  platform_user uuid := '<uuid-super-admin>';
  admin_user uuid := '<uuid-admin-empresa>';
  attendant_user uuid := '<uuid-atendente>';
  tenant_a uuid := '16db2d4a-1ee4-4626-8326-0613cab950c0';
  tenant_b uuid := '51dd4fc2-fbcb-4167-af98-98850bff5820';
begin
  if platform_user in (admin_user, attendant_user) or admin_user = attendant_user then
    raise exception 'Use três usuários distintos';
  end if;
  insert into public.tenants (id, name) values
    (tenant_a, 'LUCOF — teste de autenticação'),
    (tenant_b, 'Empresa B — teste de autenticação');
  insert into public.platform_admins (user_id) values (platform_user);
  insert into public.memberships (tenant_id, user_id, role) values
    (tenant_a, admin_user, 'company_admin'),
    (tenant_b, attendant_user, 'attendant');
  insert into public.agents (tenant_id, id, name) values
    (tenant_b, '2a9684d1-7dcf-48a0-a48b-b001838d920a', 'Agente de controle — Empresa B');
  insert into public.knowledge (tenant_id, id, title, body, kind) values
    (tenant_b, '9625a5b4-f446-46ca-9321-a69650d97fd6', 'Prazo do produto fictício B', 'Conteúdo exclusivo da Empresa B para teste de isolamento.', 'faq');
  insert into public.audit_logs (tenant_id, action) values
    (tenant_a, 'winp_auth_test'), (tenant_b, 'winp_auth_test');
end $$;

commit;

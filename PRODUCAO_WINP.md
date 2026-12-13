# Runbook de Produção — Piloto Interno da Winp (Etapa 3 + Etapa 4)

> Atualização de 13/12/2026. Consulte [o estado atual](PROJETO_STATUS.md) antes de usar este roteiro histórico. Os dois serviços estão na Cloudflare. Não repetir o provisionamento nem aplicar migrations já executadas.

Este roteiro prepara o ambiente de produção do **Winp Atendimento** separado de `winp-ai-systems-dev` e do **Agenda Sorriso**, sem reutilizar contas, credenciais ou números de outros produtos.

> **Aviso de plano (Opção B escolhida para o piloto interno):** usar uma conta Supabase dedicada à Winp no plano Free é válido **apenas para o piloto interno inicial** (o plano Free pausa projetos após 7 dias de inatividade e não oferece backup automático). Antes de ativar clientes pagantes, migre a organização Winp para **Supabase Pro** e confirme **Vercel Pro** e limites de consumo.

---

## 1. Criar o projeto Supabase de produção (conta dedicada `winpsistemas@gmail.com`)

1. Crie ou acesse a conta Supabase própria da Winp usando `winpsistemas@gmail.com` (separada da conta antiga onde estão `Agenda Sorriso` e `winp-ai-systems-dev`). Crie também o repositório **privado** no GitHub sob `winpsistemas@gmail.com` (ex.: `winp-sistemas-ai`).
2. Crie uma organização `Winp` e um projeto novo, por exemplo `winp-sistemas-prod` (região recomendada: `sa-east-1` São Paulo ou `us-east-1`, com senha de banco guardada em cofre de senhas).
3. Em **Authentication → Sign In / Providers → User Signups**:
   - **Desative** **"Allow new users to sign up"** (impede auto-cadastro público).
   - Mantenha **"Confirm email"** ativado.
   - Deixe apenas o provedor **Email** ativo.

---

## 2. Aplicar as 8 migrations em ordem (SQL Editor ou Supabase CLI)

Aplique **exatamente nesta ordem** os arquivos de `console/supabase/migrations/`:

1. `20261210000100_foundation.sql`
2. `20261210000200_agent_configuration.sql`
3. `20261210000300_knowledge_base.sql`
4. `20261210000400_text_response_quota.sql`
5. `20261210000500_whatsapp_ingest.sql`
6. `20261210000600_company_provisioning.sql`
7. `20261211000700_whatsapp_outbound_and_handoff.sql`
8. `20261211000800_platform_modules.sql`

> **Não aplique** `migrations/0001_core.sql` (D1 legado desconectado).

Verificação rápida no SQL Editor após aplicar as 8 migrations:

```sql
select tablename, rowsecurity
from pg_tables
where schemaname = 'public'
order by tablename;
```

Todas as 14 tabelas públicas (`agents`, `audit_logs`, `channels`, `contacts`, `conversations`, `events`, `knowledge`, `memberships`, `messages`, `platform_admins`, `subscriptions`, `tenant_modules`, `tenants`, `usage`) devem aparecer com `rowsecurity = true`.

---

## 3. Criar o administrador real da Winp e cadastrar a Winp como primeira empresa

1. Em **Authentication → Users → Add user → Create new user**, crie a conta real do responsável da Winp (com **Auto Confirm User** marcado e senha forte).
2. Copie o **UUID** desse usuário e execute no SQL Editor (substituindo `<UUID_ADMIN_WINP>`):

```sql
insert into public.platform_admins (user_id)
values ('<UUID_ADMIN_WINP>');
```

3. Configure as variáveis de produção na Vercel (passo 4 abaixo), acesse `https://app.atendimento.winp.com.br/login`, entre com essa conta e use o formulário **"Cadastrar empresa"** em `/empresa`:
   - **Nome da empresa:** `Winp`
   - **Código único:** `winp`
   - **E-mail do responsável:** o mesmo e-mail confirmado do passo 1.
4. Após criar a empresa `Winp`, entre em `/empresa/<tenant-id>/agentes` e `/empresa/<tenant-id>/conhecimento` para cadastrar o agente oficial da Winp (instruções, regras, tom e habilitação) e a base de conhecimento aprovada (FAQs, catálogo e preços).

---

## 4. Configurar variáveis na Vercel (`winp-atendimento-console`)

No projeto **`winp-atendimento-console`** (nunca no projeto extra `console`):

| Variável                        | Onde obter                                                                           | Escopo     |
| ------------------------------- | ------------------------------------------------------------------------------------ | ---------- |
| `NEXT_PUBLIC_SUPABASE_URL`      | Supabase → Project Settings → API (`Project URL`)                                    | Production |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase → Project Settings → API (`publishable` / `anon` key)                       | Production |
| `SUPABASE_SECRET_KEY`           | Supabase → Project Settings → API (`secret` / `service_role` key — somente servidor) | Production |
| `OPENAI_API_KEY`                | OpenAI Platform (chave dedicada ao Winp Atendimento com teto de gasto mensal)        | Production |
| `OPENAI_TEXT_MODEL`             | `gpt-5.4-mini`                                                                       | Production |
| `META_ACCESS_TOKEN`             | Token oficial do app Meta da Winp (quando o número piloto for ativado)               | Production |
| `META_GRAPH_API_VERSION`        | `v22.0`                                                                              | Production |

Após salvar e republicar `winp-atendimento-console`:

- Acesse `https://app.atendimento.winp.com.br/login` e confirme que o formulário de login aparece.
- Valide login, recarregamento de página, logout, cadastro da Winp e isolamento (RLS).

---

## 5. Criar o app Meta próprio da Winp e configurar segredos no Worker Cloudflare (`winp-atendimento`)

Na conta Meta for Developers inspecionada em 11/12/2026, existem **dois portfólios empresariais**:

- `Agenda Sorriso` (`2134502010768586`, verificado, com o app `2008764296485390` publicado e App Review em andamento) — **não reutilizar nem alterar**.
- `WINP AI Systems` (0 apps vinculados) — **portfólio dedicado para o novo app da Winp**.

Passos na Meta antes de ligar o número piloto (sem alterar o `(62) 99333-8686` antes da decisão):

1. Em `https://developers.facebook.com/apps/`, clique em **Criar aplicativo** para criar um app próprio (ex.: `Winp Sistemas AI` / `Winp Atendimento`) com caso de uso **Conectar-se com clientes pelo WhatsApp**, vinculado ao portfólio **`WINP AI Systems`**.
2. Em `business.facebook.com` → Configurações do negócio → Central de Segurança, confirme o status de verificação empresarial do portfólio **`WINP AI Systems`** com o CNPJ da Winp.
3. Conecte o número piloto escolhido e gere as credenciais oficiais do novo app (System User Token permanente + App Secret).

Em seguida, configure via `wrangler secret put` (ou em Workers & Pages → `winp-atendimento` → Settings → Variables and Secrets, sempre como **Secret**):

- `META_APP_SECRET`
- `META_VERIFY_TOKEN` (token aleatório forte escolhido pela Winp)
- `META_ACCESS_TOKEN`
- `META_GRAPH_API_VERSION` (`v22.0`)
- `SUPABASE_URL` (`https://<ref-prod>.supabase.co/`)
- `SUPABASE_SECRET_KEY`
- `OPENAI_API_KEY`
- `OPENAI_TEXT_MODEL` (`gpt-5.4-mini`)

Em seguida, vincule o `phone_number_id` oficial do número piloto ao tenant `Winp` no SQL Editor (logado como `platform_admin` ou via `service_role`):

```sql
-- Substitua os marcadores pelos valores reais do piloto da Winp
insert into public.channels (tenant_id, provider, provider_number_id, status, display_label, daily_ai_limit)
values ('<UUID_TENANT_WINP>', 'whatsapp', '<META_PHONE_NUMBER_ID>', 'testing', 'WhatsApp Piloto Winp', 100);
```

No painel do app Meta da Winp, configure o webhook apontando para:

- **Callback URL:** `https://atendimento.winp.com.br/api/public/whatsapp/webhook`
- **Verify Token:** mesmo valor de `META_VERIFY_TOKEN`
- **Webhook field:** `messages`

---

## 6. Critério de validação real (ponta a ponta) antes de declarar o WhatsApp operacional

1. **Ida e volta com IA:** enviar mensagem de texto real ao número piloto → conversa e mensagem aparecem em `/empresa/<tenant>/central` → IA responde usando a base da Winp → mensagem chega no WhatsApp real com status `Enviada` e tokens registrados no Dashboard.
2. **Deduplicação:** reenviar evento com mesmo `wamid` → nenhuma mensagem duplicada e nenhuma segunda resposta enviada.
3. **Transferência humana:** pedir para falar com uma pessoa (ou clicar em **Assumir atendimento** na Central) → status muda para `Atendimento humano` → nova mensagem do cliente **não** aciona IA → atendente responde pela Central e a mensagem chega no WhatsApp real.
4. **Falha controlada:** testar pergunta fora da base (escala para humano) e simular indisponibilidade (registra erro em `messages.delivery_error` / `audit_logs` sem inventar resposta).
5. **Medição:** conferir no Dashboard e na tabela `usage` as quantidades de mensagens recebidas/enviadas, falhas e tokens OpenAI antes de avançar para áudio.

# Histórico e Mudanças — Winp Sistemas AI (Módulo Atendimento)

**Última atualização:** 11/12/2026  
**Objetivo estratégico:** construir a plataforma própria multiempresa **Winp Sistemas AI**, começando **prioritariamente pelo serviço de Atendimento por IA** (texto no WhatsApp, áudio recebido/respondido e telefonemas via WhatsApp ou via operadora, com transferência humana). O serviço será validado primeiro na **própria Winp** até suprir todas as exigências reais de atendimento da empresa; somente depois será comercializado para outros clientes e, após a comercialização, avançaremos para a integração dos demais módulos (`Agenda`, `Gestão` e `Contabilidade`) no mesmo núcleo multiempresa.

---

## Linha do tempo de decisões e entregas

### 10/12/2026 — Fundação e fusão inicial

- Criado o aplicativo independente **Winp Atendimento** (Worker Cloudflare + página comercial + demonstração interativa com IA + assistente web da Winp em `atendimento.winp.com.br`).
- Incorporado o painel operacional Next.js + Supabase do antigo `WINP AI Systems` em `console/`, com demonstração publicada em `app.atendimento.winp.com.br/demo/dashboard`.
- Aplicadas as migrations `001` a `006` no projeto Supabase **de desenvolvimento** (`winp-ai-systems-dev`), cobrindo fundação multiempresa/RLS, agentes, base de conhecimento, cota de prévia textual, ingestão de texto WhatsApp e cadastro seguro de empresa (`provision_company`).
- Estudo de viabilidade para 5 clientes registrado em `artifacts/research/2026-12-10-cinco-clientes-custo-viabilidade.md`: operação comercial exige plano pago (Supabase Pro, Vercel Pro, orçamento para Meta/OpenAI/telefonia); não prometer operação gratuita.

### 11/12/2026 (manhã) — Entrega inicial formatada para VS Code

- Adicionada formatação reproduzível com Prettier, `AGENTS.md`, `CONTINUIDADE_PARA_OUTRA_IA.md` e `PROJETO_STATUS.md`.
- 23 testes locais aprovados (9 no Worker + 14 no painel).

### 11/12/2026 (tarde) — Auditoria ao vivo, Etapa 4 no código e Arquitetura Modular

- **Inspeção ao vivo confirmada:**
  - **Publicações:** `atendimento.winp.com.br` (piloto web ativo), `/api/status` (HTTP 200, canais oficiais em `aguardando_ativacao`), `/api/public/whatsapp/webhook` (HTTP 503 sem segredos), `app.atendimento.winp.com.br/demo/dashboard` (demonstração LUCOF), `/login` (desabilitado sem Supabase de produção).
  - **Cloudflare (`winp-atendimento`):** publicado em `atendimento.winp.com.br`, bindings `AI`, `ASSETS`, `DEMO_USER_RATE`, `DEMO_GLOBAL_RATE`; zero segredos configurados em produção; zero D1/KV/Queues vinculados. Outros projetos (`loja-lucof`, `agenda-sorriso`, `agenda-sorriso-jobs`) preservados.
  - **Supabase atual (`Agenda Sorriso`, plano Free):** 2 de 2 projetos ativos ocupados (`Agenda Sorriso` e `winp-ai-systems-dev`), impedindo criar um 3º projeto Free nessa conta. Identificado que `winp-ai-systems-dev` está com auto-cadastro público habilitado e ~10 contas de teste `@example.invalid`.
  - **GitHub (`correolucof-ctrl`):** inspecionados `agenda-sorriso` (TanStack Start + Supabase + Meta Embedded Signup + transcrição de áudio `gpt-4o-mini-transcribe` + Google Calendar + Stripe), `Winp-gestao` (Node/Docker no Render + Turso + Groq) e `winp-contabilidade` (Node puro + SQLite local). Decidido **não misturar as 4 stacks antigas** e construir a nova **Winp Sistemas AI** sobre a stack única **Next.js + Supabase PostgreSQL/RLS + Cloudflare Worker**.
  - **Meta for Developers:** confirmados **dois portfólios empresariais** — `Agenda Sorriso` (`ID 2134502010768586`, Verificado, com 1 app publicado `2008764296485390` e App Review em andamento; **não tocar**) e **`WINP AI Systems`** (`0 apps`, pronto para receber o novo app separado da Winp).
- **Decisões tomadas em 11/12/2026:**
  1. **Contas dedicadas da Winp:** usar o e-mail `winpsistemas@gmail.com` para criar nova conta **GitHub** (repositório **privado**), nova conta **Supabase** (plano Free temporário apenas para o piloto interno da Winp, migrando para Pro antes de comercializar para clientes pagantes) e demais serviços da empresa.
  2. **Provedor de IA para WhatsApp texto:** **OpenAI API** (Responses API + Structured Outputs + cota diária por empresa + registro de tokens em `usage`).
  3. **Prioridade absoluta antes de comercializar:** entregar o **serviço completo de Atendimento por IA** operando de verdade para a Winp — **texto no WhatsApp + áudio (receber e responder áudio) + telefonemas (via WhatsApp ou via operadora) + transferência humana** — para só então comercializar e, depois, integrar os módulos `Agenda`, `Gestão` e `Contabilidade`.
- **Implementado e testado localmente (sem publicação nem canal real ainda):**
  - **Migration `007` (`console/supabase/migrations/20261211000700_whatsapp_outbound_and_handoff.sql`):** evolução de `channels`, `conversations` e `messages`; `winp_private.channel_credentials` e `winp_private.whatsapp_ai_quota`; dupla deduplicação (`events` + `messages_auto_reply_once`); RPCs de backend (`prepare_whatsapp_text_turn`, `record_whatsapp_outbound_result`, `complete_human_reply_delivery`, `get_channel_access_token`) e de operação humana com RLS/auditoria (`transition_conversation_status`, `queue_human_reply`, `configure_whatsapp_channel`).
  - **Migration `008` (`console/supabase/migrations/20261211000800_platform_modules.sql`):** tabela `public.tenant_modules` com RLS para controlar por empresa os módulos `atendimento`, `agenda`, `gestao` e `contabilidade`; atualização de `provision_company` para inicializar `atendimento = 'pilot'` e demais em `'disabled'`; RPC `set_tenant_module` restrita a `platform_admin`.
  - **Motor WhatsApp texto no Worker (`src/meta-client.ts`, `src/whatsapp-ai.ts`, `src/webhook.ts`, `src/index.ts`):** ingestão síncrona + processamento assíncrono via `ctx.waitUntil`, OpenAI Responses API restrita à base confirmada da empresa, envio oficial pela Meta Cloud API com retry apenas em falhas transitórias, transferência automática para humano em caso de dúvida/falha/cota/sem agente, e silêncio da IA quando a conversa já está em modo `human`.
  - **Painel operacional (`console/`):** Central de conversas (`central.tsx`, `central-actions.ts`) com filtros, histórico, transferência humana (assumir / devolver à IA / encerrar) e envio de resposta humana pela Meta Cloud API (`console/lib/meta-whatsapp.ts`); tela de Integrações (`integrations.tsx`, `integrations-actions.ts`); catálogo e gestão de módulos (`modules.ts`, `module-actions.ts`, `empresa/page.tsx`, Dashboard com métricas reais e lista de módulos).
  - **Runbook de produção:** criado `PRODUCAO_WINP.md` com passo a passo completo para a conta `winpsistemas@gmail.com`.
  - **Qualidade local validada:** **31/31 testes locais** aprovados (12 do Worker + 19 do painel/PGlite), `tsc --noEmit` (raiz e console), `eslint` e `prettier --check .`.

---

- Em 11/12/2026, criada a organização Supabase `Winp` e o projeto `winp-sistemas-prod`; `winpsistemas@gmail.com` foi criado como `platform_admin` e a empresa `Winp` (`winp`) foi provisionada com auditoria. Módulos: `atendimento = pilot`; demais `disabled`.

## O que ainda NÃO funciona em produção / canal real

- Projeto Supabase de produção `winp-sistemas-prod` criado na organização `Winp` (Free, São Paulo); oito migrations aplicadas e verificadas. As 14 tabelas públicas têm RLS ativo; signup público está desativado.
- Login de produção da equipe em `app.atendimento.winp.com.br/login` continua desabilitado.
- Worker e painel atualizados ainda não foram publicados (a versão publicada é a de 11/12/2026 manhã).
- O número piloto escolhido é `(62) 99333-8686`; ainda falta criar o app Meta no portfólio `WINP AI Systems` e conectar o número após preparar o ambiente publicado.
- WhatsApp texto ainda não foi validado em um número real nos dois sentidos.
- **Áudio no WhatsApp** (receber áudio, transcrever e responder com áudio) ainda não foi implementado.
- **Telefonemas** (atendimento por chamada via WhatsApp Calls e/ou via operadora/telefonia VoIP) ainda não foram implementados.
- Limites comerciais, retenção/privacidade, backup (Supabase Pro) e processo repetível de onboarding (ex.: Meta Embedded Signup) vêm antes de vender para clientes pagantes.
- Módulos futuros (`Agenda`, `Gestão`, `Contabilidade`) só serão integrados **após** o Atendimento completo estar validado na Winp e comercializado.

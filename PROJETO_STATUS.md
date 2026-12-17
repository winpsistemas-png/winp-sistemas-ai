# Estado da Winp Sistemas AI

**Data:** 16/12/2026  
**Status:** Fase 1 concluída (Cérebro Modular Winp + Nova Vitrine Pública com Carrossel); Fase 2 (WhatsApp Especializado em 4 Níveis + Plantão) é a próxima prioridade.

## Publicado / Ambientes

- Vitrine pública & Winp Atendimento (`winp-atendimento`): <https://winp-atendimento.winpsistemas.workers.dev/> (`/`, `/atendimento`, `/assistente`)
- Painel operacional (`winp-atendimento-console`): <https://winp-atendimento-console.winpsistemas.workers.dev/login>
- Banco de produção (Supabase, org `Winp`): `winp-sistemas-prod` (`bhuqwqtlrqvdlkunxrkf`, São Paulo) — migrações `001` a `013` aplicadas em produção
- Meta App: `Winp Sistemas AI Atendimento` (`1494590928705303`) no portfólio `WINP AI Systems` (`1477509101156037`)

## Concluído em 16/12/2026

- **Fase 1 — Cérebro Modular Winp:**
  - Migração `20261216000900_modular_brain.sql` criada e testada com RLS em PGlite (`segment_templates`, `tenant_protocols`, `products`, `ledger_entries`, `content_drafts`, `business_actions`, `apply_segment_template`, `decide_business_action`).
  - Telas `/empresa/[tenant]/gestao` (Financeiro, Estoque, Conteúdo, Assistente IA de Gestão e fila de confirmação humana) e `/empresa/[tenant]/protocolo` (Templates de Segmento, Plantão 24h e Triagem em 4 níveis).
  - Gestão de templates de segmento no diretório `/empresa` e atalho para o Agenda Sorriso (`https://agenda.winp.com.br`).
- **Nova Vitrine Pública:**
  - Página inicial `/` da **Winp Sistemas AI** com banner carrossel de 4 slides promocionais e cartões de demonstração sem login.
  - Página do **Winp Atendimento** preservada em `/atendimento.html`.
- **Usuários de teste criados no Supabase `winp-sistemas-prod`:**
  - `kayo.ribeiro.90@gmail.com` (`platform_admin` + `company_admin` em `winp`)
  - `caio.ribeiro.90@outlook.com` (`company_admin` em `caio-cliente`)
- **Verificações locais:** `35/35` testes passando (`12` Worker + `23` Console), `tsc`, `eslint`, `prettier --check` e `next build` aprovados.

- **Reestruturação Business OS + Menu Dinâmico + Código Primeiro (16/12/2026):**
  - Menu lateral dinâmico por segmento (`Visão Geral`, `Cérebro IA`, `Clientes` com sub-área `Atendimento ao Cliente 24h`, `Financeiro & Faturas`, `Configurações` + módulos condicionais `Produtos & Estoque`, `Documentos & Obrigações`, `Marketing & Conteúdo`).
  - Migração `20261216001000_business_os_core.sql` (`invoices`, `document_requests`, CRM em `contacts`, template `contabilidade` sem estoque e RPC `lookup_customer_invoices_by_phone`).
  - Motor determinístico `src/deterministic-router.ts` para responder 2ª via de fatura e horário **100% por programação (0 tokens de IA)**.
  - Migração `010` aplicada em `winp-sistemas-prod` e painel `winp-atendimento-console` publicado na Cloudflare (atalho externo do Agenda Sorriso ocultado temporariamente do painel).
- **Fase 2 (Núcleo) — Atendimento WhatsApp 4 Níveis + Código Primeiro + Central Inteligente (16/12/2026):**
  - Migração `20261216001100_whatsapp_triage_and_alerts.sql` (`triage_alerts`, `acknowledge_triage_alert`, `triage_level`, `ai_summary` e entrega de `protocol` + `open_invoices` no turno).
  - Worker `src/webhook.ts` + `src/whatsapp-ai.ts` integrados ao roteador determinístico (0 tokens de IA para faturas/horários), validador de termos proibidos e resposta imediata de emergência.
  - Central Inteligente (`central.tsx`) exibindo prioridade (🟢🟡🟠🔴), resumo para a equipe e confirmação de recebimento de alertas.
  - Migração `011` aplicada em `winp-sistemas-prod` e ambos os Workers publicados na Cloudflare (`winp-atendimento` `bd40682d` e `winp-atendimento-console` `41b9ae4d`).
- **Fechamento Parte 2 — Brevo API + Cron de Escalonamento 5 min (17/12/2026):**
  - Migração `20261217001200_alert_escalation_and_brevo.sql` (`claim_due_alert_escalations` com `FOR UPDATE SKIP LOCKED`, `complete_alert_escalation_delivery` e rastreamento de e-mail Brevo).
  - Cliente `src/brevo-client.ts`, runner `src/escalation-jobs.ts`, Cron `*/5 * * * *` em `wrangler.jsonc` / `src/index.ts` e badges de e-mail/escalonamento em `central.tsx`.
- **Onboarding por Segmento + Amostra Interativa (17/12/2026):**
  - Migração `20261217001300_segment_onboarding.sql` (`provision_company` com `initial_segment`), seletor de segmento em `/empresa` e troca de segmento ao vivo na demonstração `/demo/[section]?segmento=...`.

## Pendente / Próxima Prioridade

1. **Fase 2 — Atendimento WhatsApp Especializado por Área:** migração `011` (`triage_alerts`), triagem 4 níveis + guardrails anti-alucinação em `src/whatsapp-ai.ts` + roteador determinístico conectado ao turno do WhatsApp, Central Inteligente com confirmação de recebimento e alertas via Brevo + Cron Worker.
2. **Desbloqueio Meta & Segredos:** resolver posse do número `(62) 99333-8686` (ou usar número dedicado) e configurar `META_APP_SECRET`, `META_ACCESS_TOKEN` e `OPENAI_API_KEY` nos Workers Cloudflare.
3. **Domínio `www.winp.com.br`:** vincular zona DNS na conta Cloudflare da Winp quando pronto para virar o portal principal.

> Leia `CONTINUIDADE_PARA_OUTRA_IA.md` para a arquitetura completa, roadmap detalhado e a regra obrigatória de atualização contínua da documentação.

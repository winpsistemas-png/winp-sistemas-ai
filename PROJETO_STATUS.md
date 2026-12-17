# Estado da Winp Sistemas AI

**Data:** 17/12/2026  
**Status:** Fases 1, 1.5 (Business OS) e 2 (Atendimento 4 níveis + Código Primeiro + Brevo API + Cron 5 min + Onboarding/Demo por segmento) concluídas e publicadas; pendente configuração das chaves externas (OpenAI, Meta, Brevo) e piloto real no WhatsApp para iniciar comercialização do Atendimento.

## Publicado / Ambientes

- Vitrine pública & Webhook/Cron (`winp-atendimento`, versão `80ebb445`, Cron `*/5 * * * *`): <https://winp-atendimento.winpsistemas.workers.dev/> (`/`, `/atendimento`, `/assistente`)
- Painel operacional Business OS (`winp-atendimento-console`, versão `1c156ed3`): <https://winp-atendimento-console.winpsistemas.workers.dev/login> e amostra por segmento <https://winp-atendimento-console.winpsistemas.workers.dev/demo/dashboard?segmento=contabilidade>
- Banco de produção (Supabase, org `Winp`): `winp-sistemas-prod` (`bhuqwqtlrqvdlkunxrkf`, São Paulo) — **migrações `001` a `013` aplicadas em produção**
- Meta App: `Winp Sistemas AI Atendimento` (`1494590928705303`) no portfólio `WINP AI Systems` (`1477509101156037`)

## Concluído (16–17/12/2026)

- **Vitrine Pública Winp Sistemas AI:** página inicial `/` com carrossel de 4 slides promocionais, `/atendimento` preservado com demo por setores e `/assistente` em Workers AI.
- **Painel Business OS & Menu Dinâmico (`009`–`010`):** login direto para cliente de 1 empresa, menu dinâmico por segmento (6 templates: `contabilidade`, `saude`, `oficina`, `comercio`, `farmacia`, `personalizado`), **Clientes** (CRM + sub-área `Atendimento ao Cliente 24h`, `Protocolo & Plantão`, `Agentes`, `Conhecimento`), **Financeiro & Faturas**, **Cérebro IA** (propostas com confirmação humana), **Produtos & Estoque**, **Documentos & Obrigações** e **Marketing**.
- **Atendimento Especializado + Economia de IA + Plantão (`011`–`012`):**
  - **Código Primeiro (R\$ 0 de IA):** 2ª via de fatura e horário de funcionamento respondidos 100% por programação (`src/deterministic-router.ts` + `lookup_customer_invoices_by_phone`).
  - **IA 4 Níveis + Guardrails:** classificação Normal/Moderado/Urgente/Emergência, bloqueio anti-alucinação de termos proibidos e orientação imediata de emergência.
  - **Alertas & Escalonamento:** tabela `triage_alerts`, botão **Confirmar recebimento** na Central, cliente **Brevo API** (`src/brevo-client.ts`) e **Cron `*/5 * * * *`** (`src/escalation-jobs.ts` + `claim_due_alert_escalations` com `FOR UPDATE SKIP LOCKED`).
- **Onboarding & Amostra por Segmento (`013`):** `provision_company` com `initial_segment`, seletor de segmento em `/empresa` e troca ao vivo de segmento em `/demo/[section]?segmento=...`.
- **Usuários de teste ativos no `winp-sistemas-prod`:** `kayo.ribeiro.90@gmail.com` (`platform_admin` + `company_admin` em `winp`) e `caio.ribeiro.90@outlook.com` (`company_admin` em `caio-cliente`).
- **Qualidade:** **`47/47` testes passando** (`23` Worker + `24` Console/PGlite RLS), `tsc`, `eslint`, `prettier --check` e `next build` aprovados.

## O Que Falta para Comercializar o Winp Atendimento

1. **Chaves externas nos Workers Cloudflare** _(ainda sem nenhuma chave configurada)_:
   - `winp-atendimento`: `OPENAI_API_KEY`, `META_APP_SECRET`, `META_ACCESS_TOKEN`, `BREVO_API_KEY`, `BREVO_FROM_EMAIL`, `JOBS_CRON_SECRET`.
   - `winp-atendimento-console`: `OPENAI_API_KEY`, `META_ACCESS_TOKEN`.
2. **Número piloto na Meta & Teste real ponta a ponta:** vincular número dedicado (ou resolver posse de `(62) 99333-8686`) no App `1494590928705303`, testar 2ª via por código, IA 4 níveis, e-mail Brevo, escalonamento no Cron, pausa humana e isolamento entre 2 empresas.
3. **Domínio `www.winp.com.br` + Supabase Pro:** apontar DNS na Cloudflare da Winp e garantir backup testado antes de clientes pagantes 24/7.
4. **Escala comercial (Fases 3 e 4):** Meta Embedded Signup + criptografia `AES-256-GCM`, áudio no WhatsApp (SSRF-safe + transcrição), Módulo Agenda genérico, trials de 14 dias + carteira de créditos + Stripe e LGPD.

> Leia `CONTINUIDADE_PARA_OUTRA_IA.md` para a arquitetura completa, comandos e a regra obrigatória de atualização contínua da documentação.

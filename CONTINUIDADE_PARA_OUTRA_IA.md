# Winp Sistemas AI — Guia Mestre de Continuidade para Outra IA

> **REGRA OBRIGATÓRIA DE MANUTENÇÃO DESTE ARQUIVO:**
> Toda IA (ou desenvolvedor) que trabalhar neste repositório **DEVE atualizar este arquivo (`CONTINUIDADE_PARA_OUTRA_IA.md`) e `PROJETO_STATUS.md` ao final de cada etapa concluída ou mudança estrutural/drástica**, registrando: o que foi feito, migrações aplicadas, o que foi publicado em produção e qual é a próxima prioridade exata. O proprietário trabalha a partir de computadores diferentes e usa este arquivo como memória central do projeto.

**Última atualização:** 16/12/2026  
**Repositório oficial:** `https://github.com/winpsistemas-png/winp-sistemas-ai` (branch `main`)  
**Domínio alvo final:** `https://www.winp.com.br` (atualmente publicado em `*.winpsistemas.workers.dev`)

---

## 1. Visão e Objetivo Final do Projeto

A **Winp Sistemas AI** é uma **plataforma SaaS multiempresa (1 único serviço para vários segmentos)** que funciona como o **Cérebro de Gestão e Comunicação Empresarial por IA**.

### Por que unificamos tudo em um único sistema?

Em vez de criar e manter um software separado para odontologia, outro para hospital, outro para oficina mecânica e outro para loja, a Winp concentra **tudo em um único núcleo multiempresa** com:

1. **Cérebro de Gestão Modular (inspirado no `Winp-gestao`):**
   - Cada empresa recebe uma **sala modular isolada** (RLS rigoroso no PostgreSQL com chaves compostas `(tenant_id, id)`).
   - Ativação de módulos por **Templates de Segmento** (_Saúde/Clínica_, _Oficina/Serviços Técnicos_, _Comércio/Loja_, _Farmácia_ e _Personalizado_) ou seleção manual pelo `platform_admin`.
   - Módulos da sala: `atendimento`, `agenda`, `financeiro`, `estoque`, `vendas`, `vitrine`, `redes_sociais`, `contabilidade`.
   - **IA de Gestão com Confirmação Humana:** consulta apenas os módulos liberados na sala e **nunca** altera estoque/financeiro/conteúdo sozinha — cria propostas pendentes em `business_actions` que o administrador da empresa confirma ou rejeita atomicamente no painel.
2. **Módulo de Comunicação Especializado por Área (inspirado no `agenda-sorriso`, com foco multi-segmento):**
   - Cada empresa configura (com ajuda do profissional da sua área) a **Base de Conhecimento**, o **Agente** e o **Protocolo Especializado em 4 Níveis + Plantão 24h**:
     - 🟢 **Normal:** IA resolve com autonomia usando fatos confirmados.
     - 🟡 **Moderado:** IA passa orientações aprovadas e aciona o **contato secundário**.
     - 🟠 **Urgente:** IA orienta imediatamente e aciona o **contato principal** (com escalonamento automático ao secundário se ninguém confirmar recebimento no prazo).
     - 🔴 **Emergência extrema:** IA orienta socorro imediato (ex.: SAMU 192 / Bombeiros 193) sem esperar resposta e avisa os responsáveis em paralelo.
   - **Central de Atendimento Inteligente:** pausa automática da IA quando um humano assume, resumo estruturado e controle de confirmação de alertas.
3. **Vitrine Pública (antes de logar):**
   - A página inicial (`/`) apresenta a **Winp Sistemas AI** com **banner carrossel de propaganda** destacando os serviços (Winp Atendimento, Cérebro de Gestão Modular, Protocolo & Plantão 24h e Agenda Sorriso) + acesso direto às **demonstrações sem login**.
   - Clicar no destaque **Winp Atendimento** abre `/atendimento.html` (página dedicada do módulo de comunicação com demonstração interativa por setores + chat público `/assistente.html`).
   - O **Agenda Sorriso** (`https://agenda.winp.com.br/`) permanece como serviço separado acessível pelo painel da Winp durante a transição; futuramente seus clientes poderão migrar para o ecossistema Winp.

---

## 2. Stack Única Oficial (100% Conta Winp)

Não misturar contas, bancos ou credenciais dos projetos antigos da conta Lucof (`correolucof-ctrl`, Render, Turso, Groq, app Meta do Agenda Sorriso). Tudo na Winp usa esta stack única:

| Camada                              | Serviço / Conta                                                              | Identificação                                                                            |
| :---------------------------------- | :--------------------------------------------------------------------------- | :--------------------------------------------------------------------------------------- |
| **Código-fonte**                    | GitHub (`winpsistemas-png`)                                                  | `winpsistemas-png/winp-sistemas-ai`                                                      |
| **Worker Público & Webhook**        | Cloudflare (`Winpsistemas@gmail.com`)                                        | `winp-atendimento` (`https://winp-atendimento.winpsistemas.workers.dev`)                 |
| **Painel Operacional (`console/`)** | Cloudflare Workers (`vinext` + Next.js 16)                                   | `winp-atendimento-console` (`https://winp-atendimento-console.winpsistemas.workers.dev`) |
| **Banco & Auth (Produção)**         | Supabase (Org `Winp`)                                                        | `winp-sistemas-prod` (`bhuqwqtlrqvdlkunxrkf`, São Paulo)                                 |
| **WhatsApp Oficial**                | Meta Portfolio `WINP AI Systems` (`1477509101156037`)                        | App `Winp Sistemas AI Atendimento` (`1494590928705303`)                                  |
| **E-mails & Alertas de Plantão**    | Brevo (API HTTPS)                                                            | A configurar na Fase 2                                                                   |
| **Modelos de IA**                   | Cloudflare Workers AI (web pública) + OpenAI Responses API (painel/WhatsApp) | `gemma-4-26b-a4b-it` / `gpt-5.4-mini`                                                    |

---

## 3. Estrutura do Repositório

| Caminho                                    | Responsabilidade                                                                                                                                                                                                                                                  |
| :----------------------------------------- | :---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `public/index.html` + `home-carousel.*`    | Página inicial da **Winp Sistemas AI** com banner carrossel de 4 slides e vitrine de demonstrações.                                                                                                                                                               |
| `public/atendimento.html` + `app.js`       | Página comercial dedicada do **Winp Atendimento** com demo interativa por setor.                                                                                                                                                                                  |
| `public/assistente.html` + `assistente.js` | Chat público da Assistente da Winp (Workers AI).                                                                                                                                                                                                                  |
| `src/`                                     | Worker Cloudflare: `index.ts`, `demo.ts`, `webhook.ts`, `whatsapp-ai.ts`, `meta-client.ts`.                                                                                                                                                                       |
| `test/`                                    | Testes automatizados do Worker (`12` testes).                                                                                                                                                                                                                     |
| `console/app/`                             | Painel Next.js 16 / `vinext`: login (`POST /login/entrar`), `/demo/[section]`, `/empresa` (diretório + templates de segmento + módulos), `/empresa/[tenant]/[section]` (`dashboard`, `gestao`, `protocolo`, `central`, `agentes`, `conhecimento`, `integracoes`). |
| `console/lib/`                             | `modules.ts`, `sections.ts`, `segment-templates.ts`, `brain-ai.ts`, `text-response.ts`, `meta-whatsapp.ts`, `knowledge.ts`, `access.ts`, `supabase.ts`.                                                                                                           |
| `console/supabase/migrations/`             | **9 migrações SQL** (`001` a `009`) com RLS estrito, chaves compostas e RPCs `SECURITY DEFINER`.                                                                                                                                                                  |
| `console/tests/`                           | Testes em PostgreSQL embutido (`PGlite` RLS), IA de Gestão (`brain-ai`), prévia textual, Meta WhatsApp e E2E (`23` testes unitários/RLS).                                                                                                                         |
| `migrations/0001_core.sql`                 | Legado D1 antigo — **NÃO aplicar**.                                                                                                                                                                                                                               |

---

## 4. O Que Já Está Concluído (até 16/12/2026)

### ✅ Fase 1 — Cérebro Modular Winp + Nova Vitrine Pública

- **Migração `009` (`20261216000900_modular_brain.sql`):**
  - Tabelas `segment_templates` (5 templates: `saude`, `oficina`, `comercio`, `farmacia`, `personalizado`), `tenant_protocols`, `products`, `ledger_entries`, `content_drafts`, `business_actions`.
  - Expansão de `tenant_modules` para 9 módulos.
  - RPCs `apply_segment_template` (restrito a `platform_admin`) e `decide_business_action` (restrito a `company_admin`, valida módulo ativo e aplica atomicamente com auditoria).
- **Painel (`console/`):**
  - Nova aba **Gestão & Cérebro IA** (`/empresa/[tenant]/gestao`) com Financeiro, Produtos/Estoque, Conteúdo, Assistente IA de Gestão e fila de confirmação humana.
  - Nova aba **Protocolo & Plantão** (`/empresa/[tenant]/protocolo`) com pré-preenchimento por template de segmento, contatos principal/secundário, 4 níveis, termos proibidos e aprovação pelo profissional.
  - Gestão de **Templates de Segmento** no diretório `/empresa` e atalho para o **Agenda Sorriso** (`https://agenda.winp.com.br`).
- **Vitrine Pública (`public/`):**
  - Nova página inicial da **Winp Sistemas AI** (`/`) com carrossel de 4 slides promocionais e cartões de demonstração sem login.
  - **Winp Atendimento** preservado em `/atendimento.html` com retorno `← Winp IA`.
- **Contas de teste cadastradas no Supabase `winp-sistemas-prod` (nunca colocar senhas no Git):**
  - `winpsistemas@gmail.com` — `platform_admin` + `company_admin` (`winp`)
  - `kayo.ribeiro.90@gmail.com` (Caio Admin) — `platform_admin` + `company_admin` (`winp`)
  - `caio.ribeiro.90@outlook.com` (Caio Cliente) — `company_admin` (`caio-cliente` / `Empresa Teste — Caio Cliente`)
- **Qualidade local:** `npm run format:check` e `npm run check:all` passando (`35/35` testes: `12` do Worker + `23` do Console, ESLint, TypeScript e `next build`).

### ✅ Fase 1.5 — Reestruturação Business OS + Menu Dinâmico + Economia de IA ("Código Primeiro") (16/12/2026)

- **Menu lateral dinâmico por segmento (`console/lib/sections.ts` + `console/app/panel.tsx`):**
  - Exibe sempre o **Núcleo Base**: `Visão Geral`, `Cérebro IA`, `Clientes`, `Financeiro & Faturas`, `Configurações`.
  - Exibe **somente se ativos no segmento**: `Produtos & Estoque` (oculto para Contabilidade/Clínica), `Documentos & Obrigações` (`contabilidade`) e `Marketing & Conteúdo` (`redes_sociais`).
  - Cliente de 1 única empresa entra **direto no Dashboard** ao fazer login (sem passar por lista intermediária `/empresa`).
- **Aba `Clientes` unificada (`console/app/empresa/clientes.tsx`):**
  - Sub-abas internas: **Base de Clientes (CRM)** + **Atendimento ao Cliente (Winp 24h)** + **Protocolo & Plantão 24h** + **Agentes IA** + **Base de Conhecimento**.
- **Migração `010` (`20261216001000_business_os_core.sql`):**
  - Template **`contabilidade`** (`atendimento`, `financeiro`, `contabilidade` — sem estoque).
  - CRM expandido em `contacts` (`document_number`, `email`, `notes`).
  - Tabela **`invoices`** (Faturas/Cobranças) + RPC **`lookup_customer_invoices_by_phone`** e tabela **`document_requests`** (Documentos & Obrigações).
- **Motor Determinístico "Código Primeiro" (`src/deterministic-router.ts`):**
  - Resolve consultas estruturadas (2ª via de fatura/boleto, horário de funcionamento) **100% por programação (R$ 0 de IA)** antes de acionar qualquer modelo generativo.

### ✅ Fase 2 (Núcleo) — Atendimento WhatsApp Especializado em 4 Níveis + Código Primeiro + Central Inteligente (16/12/2026)

- **Migração `011` (`20261216001100_whatsapp_triage_and_alerts.sql`):**
  - `conversations.triage_level` (`normal | moderate | urgent | emergency`) e `conversations.ai_summary`.
  - Tabela **`triage_alerts`** (RLS por tenant) + RPC **`acknowledge_triage_alert`** (confirmação de recebimento separada do envio, com auditoria).
  - `prepare_whatsapp_text_turn` atualizado para entregar `protocol` + `open_invoices` ao Worker; `record_whatsapp_outbound_result` atualizado para gravar `triage_level`, `ai_summary` e criar alertas automáticos.
- **Worker (`src/webhook.ts` + `src/whatsapp-ai.ts` + `src/deterministic-router.ts`):**
  - Executa **Código Primeiro (0 tokens de IA)** para 2ª via de faturas e horário de funcionamento antes de acionar a OpenAI.
  - IA classifica nos **4 níveis**, bloqueia termos de `protocol.prohibited_terms` (validador anti-alucinação) e em `emergency` devolve orientação imediata sem aguardar humano.
- **Central Inteligente (`console/app/empresa/central.tsx`):**
  - Badges de prioridade (🟢🟡🟠🔴), resumo estruturado para a equipe e painel de **Alertas de Plantão** com botão **Confirmar recebimento**.
- **Fechamento da Parte 2 — Brevo API + Cron de Escalonamento (17/12/2026):**
  - Migração `012` (`20261217001200_alert_escalation_and_brevo.sql`): colunas de entrega de e-mail e escalonamento em `triage_alerts`, `claim_due_alert_escalations` (`FOR UPDATE SKIP LOCKED`) e `complete_alert_escalation_delivery`.
  - `src/brevo-client.ts` (API HTTPS Brevo `/v3/smtp/email` com fallback silencioso sem chave) + `src/escalation-jobs.ts` + Cron `*/5 * * * *` no Worker (`wrangler.jsonc` + `scheduled()` em `src/index.ts` + `POST /api/internal/jobs/escalate` com `JOBS_CRON_SECRET`).
  - Central (`central.tsx`) exibe status real de entrega de e-mail Brevo e de escalonamento ao plantão secundário.
- **Passo 2 — Onboarding por Segmento + Amostra Pública Interativa (17/12/2026):**
  - Migração `013` (`20261217001300_segment_onboarding.sql`): `provision_company(..., initial_segment)` já cria a empresa com `segment_slug`, sala modular exata do segmento e protocolo inicial em 1 passo.
  - Amostra pública `/demo/[section]?segmento=...` permite trocar de segmento ao vivo e ver o menu lateral adaptar-se na hora (ex.: _Contabilidade_ esconde _Produtos & Estoque_ e exibe _Documentos & Obrigações_).
  - Formulário "Cadastrar empresa" em `/empresa` inclui seletor de segmento.
- **Status em produção (17/12/2026):** migrações `001` a `013` aplicadas em `winp-sistemas-prod`, Cron `*/5 * * * *` ativo no `winp-atendimento` (`80ebb445`) e `winp-atendimento-console` (`1c156ed3`) publicado.

---

## 5. Roadmap — Próximas Etapas em Ordem

### 🔜 Fase 2 — Atendimento WhatsApp Especializado por Área (Próxima Prioridade)

1. **Migração `010_triage_alerts_and_protocol_turn.sql`:**
   - Tabela `triage_alerts` (RLS por tenant): `severity` (`normal | moderate | urgent | emergency`), `summary`, `notified_contact`, `sent_at`, `acknowledged_at`, `acknowledged_by`, `escalated_to_secondary_at`.
   - Atualizar `conversations` com `triage_level` e `ai_summary`.
   - Atualizar `prepare_whatsapp_text_turn` e `record_whatsapp_outbound_result` para carregar `tenant_protocols` no turno da IA e gravar automaticamente o nível de triagem + alerta quando `moderate | urgent | emergency`.
2. **Motor de IA com Triagem em 4 Níveis + Guardrails Anti-Alucinação (`src/whatsapp-ai.ts`):**
   - Classificar `severity: normal | moderate | urgent | emergency` considerando horário da empresa (aberta vs. fechada).
   - Em `emergency`: orientar imediatamente com `emergency_service_name` / `emergency_service_phone` sem aguardar humano e criar alerta paralelo.
   - **Validador de saída (padrão `agenda-sorriso`):** bloquear qualquer termo em `tenant_protocols.prohibited_terms` e rejeitar preços/horários não presentes na base confirmada, fazendo fallback seguro para handoff humano.
3. **Central de Atendimento Inteligente (`console/app/empresa/central.tsx`):**
   - Exibir badges de prioridade (🟢 Normal, 🟡 Moderado, 🟠 Urgente, 🔴 Emergência), resumo para o profissional, status de plantão e botão **Confirmar recebimento do alerta** (separado do envio).
   - Garantir pausa automática da IA quando `status = 'human'`.
4. **Alertas reais de Plantão via Brevo + Cron Worker (`workers/jobs`):**
   - Enviar e-mail de alerta via API HTTPS da Brevo para o contato principal/secundário.
   - Worker cron (`*/5 * * * *`) usando `FOR UPDATE SKIP LOCKED` para escalonar alertas não confirmados dentro de `escalation_timeout_minutes` para o contato secundário.

### Fase 3 — WhatsApp Oficial Multi-empresa em Produção + Áudio + Agenda Genérica

1. **Desbloqueio do número piloto Meta** (resolver posse de `(62) 99333-8686` ou usar número novo dedicado no portfólio `WINP AI Systems`) e configurar segredos nos Workers (`META_APP_SECRET`, `META_ACCESS_TOKEN`, `OPENAI_API_KEY`).
2. **Meta Embedded Signup (coexistência) + Criptografia `AES-256-GCM`** de tokens por empresa no Edge (`META_TOKEN_ENCRYPTION_KEY`) + máquina de estados `unresolved` sem reenvio duplicado em erros `>= 500`.
3. **Áudio no WhatsApp:** download com allowlist SSRF (`lookaside.fbsbx.com` / `graph.facebook.com`, limite 10 MB) + transcrição (`gpt-4o-mini-transcribe`).
4. **Módulo Agenda Genérico:** profissionais/recursos, serviços com duração, bloqueios, prevenção de conflitos, lembretes no Worker cron e Google Calendar OAuth.

### Fase 4 — Operação Comercial SaaS & Domínio `www.winp.com.br`

1. **Testes gratuitos de 14 dias** gerenciados pelo admin + **carteira de créditos idempotente** (`300 / 800 / 2.000` créditos) + **Stripe** (quando cobrança for habilitada).
2. **LGPD & Governança:** Política de Privacidade, Termos ativos, exportação JSON paginada por empresa e ensaio de restauração de backup no Supabase.
3. **Domínio `www.winp.com.br`:** vincular zona DNS na conta Cloudflare da Winp e apontar a vitrine `/` e o painel `app.winp.com.br` (ou subdomínio escolhido).
4. **Migração gradual** dos clientes do Agenda Sorriso para a plataforma Winp quando validado 100% em produção.

---

## 6. Comandos de Desenvolvimento (Windows / Node 24.22+)

```powershell
# Na raiz do repositório
npm ci
npm --prefix console ci

# Validação completa obrigatória antes de commit/deploy
npm run format:check
npm run check:all

# Deploy dos Workers (conferir conta Cloudflare Winpsistemas@gmail.com)
npm run deploy
npm --prefix console run deploy:vinext
```

- **Nunca** commitar `.env.local`, senhas, tokens, chaves API ou fixtures de autenticação.
- **Sempre** atualizar `CONTINUIDADE_PARA_OUTRA_IA.md` e `PROJETO_STATUS.md` ao encerrar qualquer etapa ou mudança relevante.

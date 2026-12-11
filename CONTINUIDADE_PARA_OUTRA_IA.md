# Continuidade — Winp Atendimento

**Atualizado em:** 11/12/2026  
**Objetivo:** a Winp usar primeiro seu próprio atendimento por IA; depois, transformar o mesmo sistema multiempresa em serviço para clientes pagantes. Esta pasta contém o código, sem credenciais ou sessões.

## Leia nesta ordem

1. `HISTORICO_E_MUDANCAS.md` — linha do tempo completa de decisões, auditorias e entregas.
2. `CONTINUIDADE_PARA_OUTRA_IA.md` — visão rápida de continuidade e regras de segurança.
3. `PROJETO_STATUS.md` — estado observado e bloqueios.
4. `PRODUCAO_WINP.md` — roteiro passo a passo de subida da produção (`winpsistemas@gmail.com`).
5. `PLANO.md` — critérios de implantação e sequência comercial.
6. `README.md` e `console/README.md` — visão técnica e comandos.

## Estrutura

| Caminho                        | Responsabilidade                                                   |
| ------------------------------ | ------------------------------------------------------------------ |
| `src/`                         | Worker Cloudflare: site, IA web, status e webhook Meta.            |
| `public/`                      | Site comercial, demonstração por setores e assistente web da Winp. |
| `test/`                        | Testes do Worker, assinatura do webhook e IA web.                  |
| `console/app/`                 | Painel Next.js com demonstração, login e áreas por empresa.        |
| `console/lib/`                 | Acesso Supabase, regras de conhecimento e prévia de texto.         |
| `console/supabase/migrations/` | Esquema PostgreSQL, RLS, ingestão WhatsApp e cadastro de empresas. |
| `console/tests/`               | Testes de isolamento, permissões e respostas textuais.             |
| `migrations/0001_core.sql`     | Banco D1 antigo, preservado para histórico; **não aplicar**.       |

## O que já funciona

- [Assistente web da Winp](https://atendimento.winp.com.br/assistente) responde perguntas sobre o serviço com Workers AI e encaminha propostas à equipe por link de WhatsApp. A conversa não é salva nem enviada automaticamente à equipe.
- [Demonstração por setores](https://atendimento.winp.com.br/#demonstracao) usa IA com cenários fictícios, claramente identificados.
- [Demonstração do painel](https://app.atendimento.winp.com.br/demo/dashboard) abre no domínio da Winp com dados fictícios. O login da equipe permanece desabilitado por falta de Supabase de produção.
- O webhook `/api/public/whatsapp/webhook` verifica assinatura Meta e já tem no código o fluxo completo de **texto** (ingestão idempotente, resolução da empresa/agente/base de conhecimento, resposta com OpenAI, envio oficial pela Meta Cloud API, registro de uso/erros e transferência humana), testado localmente com mocks e PGlite. No ambiente publicado, continua respondendo indisponível até configurar segredos e número piloto.
- A Central de conversas (`console/app/empresa/central.tsx`) e Integrações (`integrations.tsx`) agora permitem visualizar histórico, assumir atendimento humano, devolver à IA, encerrar, responder pelo canal oficial e ajustar mensagem de encaminhamento — validados localmente por TypeScript, ESLint e testes RLS/unitários.
- O projeto Supabase de produção `winp-sistemas-prod` foi criado na organização `Winp` (Free, região São Paulo) e recebeu as oito migrations em ordem. Consulta remota confirmou 14 tabelas públicas com RLS ativo. Signup público está desativado; confirmação de e-mail e provedor Email estão ativos. `winpsistemas@gmail.com` é `platform_admin`; o tenant `winp` está provisionado com `atendimento = pilot` e os demais módulos desativados.
- Cadastro de empresa exige administrador da plataforma, código único e responsável com acesso já confirmado. O formulário está no código do painel e os limites de permissão foram testados localmente.

## O que falta para a Winp operar de verdade

1. O número piloto escolhido é o número comercial atual **(62) 99333-8686**. Ainda não foi migrado nem conectado à Cloud API.
2. Criar o novo aplicativo Meta da Winp vinculado ao portfólio **`WINP AI Systems`** (já existente na conta com 0 apps) e confirmar sua verificação de empresa em `business.facebook.com`, sem tocar no app `2008764296485390` do Agenda Sorriso.
3. Configurar as variáveis na Vercel (`winp-atendimento-console`) e publicar o painel atualizado. O projeto Supabase de produção, as oito migrations e o primeiro tenant já estão configurados.
4. Publicar o Worker e o painel atualizados, configurar os segredos oficiais (Meta, Supabase de produção e OpenAI) e vincular o número piloto da Winp em `public.channels`.
5. Validar texto no número real, depois implementar e validar **áudio recebido/respondido** e **telefonemas (via WhatsApp ou via operadora)**. Todos os três canais de atendimento (texto, áudio e telefone) + transferência humana devem suprir as exigências reais da própria Winp **antes** da comercialização.
6. Acrescentar limites por cliente, retenção, privacidade, auditoria, backup (Supabase Pro + Vercel Pro) e fluxo repetível de ativação de novos números (ex.: Meta Embedded Signup) para comercializar o serviço.
7. Somente **após** comercializar o Atendimento IA, integrar os demais módulos da **Winp Sistemas AI** (`Agenda`, `Gestão` e `Contabilidade`) sobre o mesmo núcleo multiempresa (`tenant_modules`).

**Critério para chamar o WhatsApp operacional:** uma mensagem de teste chega ao número piloto, aparece no painel da empresa correta, recebe resposta enviada pela API oficial, pode ser assumida por uma pessoa e não se repete se a Meta reenviar o webhook. Testar também erro do modelo e falha no envio.

## Decisões e limites

- O primeiro cliente interno é a **Winp**. O produto futuro continua multiempresa; não criar um segundo backend isolado para ela.
- A IA web usa Cloudflare Workers AI (`@cf/google/gemma-4-26b-a4b-it`), com limites aproximados por visitante e globais. A franquia gratuita não é garantia de disponibilidade para operação comercial.
- A prévia textual do painel usa código OpenAI, porém não há `OPENAI_API_KEY` configurada na publicação. Não apresentar essa prévia como ativa.
- A Vercel tem o projeto correto `winp-atendimento-console`. Um projeto extra `console`, protegido e sem domínio, foi criado durante a publicação; a CLI exige aprovação humana para excluí-lo.
- O repositório de origem tinha um `.env.local` temporário criado pela CLI Vercel e ignorado pelo Git. A revisão automática bloqueou sua remoção. **Esta cópia de entrega não inclui o arquivo.**

## Como continuar com segurança

- Trabalhe nesta pasta com `npm ci` na raiz e `npm --prefix console ci`. Não copie `.env.local`, tokens, cookies, arquivos `.vercel` ou a fixture local de autenticação de outro computador.
- Execute `npm run check:all` e `npm run format:check` antes de publicar. `npm run format` padroniza o código.
- Consulte `console/.env.example` para nomes de variáveis. Obtenha credenciais no ambiente de destino, em campos protegidos. Nunca coloque valores em commits, documentação ou chat.
- Ao editar o Worker, publique apenas o Worker. Ao editar `console/`, publique no projeto Vercel **`winp-atendimento-console`**, conferindo o vínculo antes do deploy.
- Não declare WhatsApp, áudio, chamadas ou painel de equipe operacionais apenas por build aprovado ou HTTP 200: confirme o fluxo real de ponta a ponta.

## Próxima tarefa concreta

Criar a conta dedicada `winpsistemas@gmail.com` no GitHub (repositório privado) e no Supabase (projeto de produção), aplicar as 8 migrations seguindo `PRODUCAO_WINP.md`, desativar o signup público, configurar Vercel + Cloudflare, cadastrar a Winp como primeira empresa, criar o app Meta separado no portfólio `WINP AI Systems` e validar WhatsApp texto ponta a ponta no número piloto — avançando em seguida para áudio e telefonemas (via WhatsApp ou operadora) antes da comercialização.

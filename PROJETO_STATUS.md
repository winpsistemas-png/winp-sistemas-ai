# Estado do Winp Atendimento

**Data:** 13/12/2026  
**Status:** em andamento — piloto web ativo; canais oficiais pendentes.

## Publicado na Cloudflare em 13/12/2026

- [Assistente](https://winp-atendimento.winpsistemas.workers.dev/assistente) e [status](https://winp-atendimento.winpsistemas.workers.dev/api/status). O chat web respondeu ao teste via Workers AI.
- [Painel](https://winp-atendimento-console.winpsistemas.workers.dev/login). O formulário e a demonstração retornaram HTTP 200. As rotas de empresa sem sessão redirecionaram para o login.
- No preview local com Supabase de produção, o administrador acessou o dashboard e a Central e saiu da sessão. Atendimento em piloto e outros três módulos desabilitados.
- Supabase configurado nos dois Workers. O webhook em `/api/public/whatsapp/webhook` devolveu o desafio de teste e recusou a consulta sem token. POST ainda indisponível (503). O token de verificação foi definido apenas no Worker de atendimento.
- A conta não listou zonas. DNS preservado. Os endereços de 11/12 abaixo são históricos.

- Meta criou o app Winp Sistemas AI Atendimento no portfólio WINP AI Systems e confirmou a assinatura automática de messages v27.0. O recebimento de mensagens reais depende das credenciais e da ativação do canal.
- O painel publicado agora usa POST em /login/entrar e distingue falhas de origem, preenchimento, credenciais, limite e serviço. O login público com sessão ainda precisa ser validado.

## Histórico

- Assistente web respondeu perguntas reais de teste e explicou corretamente que WhatsApp e telefonia ainda não estão ativos.
- Migração de cadastro de empresa aplicada ao Supabase de desenvolvimento; função e coluna verificadas. Nenhuma empresa real foi criada.
- Publicações verificadas ao vivo em 11/12/2026: `atendimento.winp.com.br` (piloto web ativo, webhook em HTTP 503 sem segredos), `app.atendimento.winp.com.br/demo/dashboard` (demonstração LUCOF) e `/login` (desabilitado sem Supabase de produção).
- **Testado localmente (sem canal real conectado):** fluxo completo de WhatsApp texto multiempresa e base modular da plataforma **Winp Sistemas AI** implementados no código — migrations `20261211000700_whatsapp_outbound_and_handoff.sql` e `20261211000800_platform_modules.sql` (`tenant_modules` com `atendimento`, `agenda`, `gestao`, `contabilidade`), motor OpenAI + envio oficial Meta Cloud API (`src/whatsapp-ai.ts`, `src/meta-client.ts`, `src/webhook.ts`) e Central de conversas + Integrações + gestão de módulos no painel (`console/app/empresa/`). Passaram **31 testes locais** (12 do Worker + 19 do painel/PGlite), lint, TypeScript e verificação de formatação.
- **Meta for Developers verificado ao vivo em 11/12/2026:** a conta já possui dois portfólios — `Agenda Sorriso` (verificado, com 1 app publicado e App Review em andamento; não tocar) e `WINP AI Systems` (0 apps vinculados, pronto para receber o novo app separado da Winp).
- Runbook operacional de produção documentado em `PRODUCAO_WINP.md` para conta dedicada `winpsistemas@gmail.com`.

## Pendente

- Validar login no painel publicado. Configurar credenciais oficiais Meta e OpenAI nos serviços correspondentes antes de ativar o canal.

- Número piloto escolhido: (62) 99333-8686. Concluir verificação do número e vínculo ao canal da Winp.
- Validação real de ponta a ponta (ida e volta) no número piloto: IA, deduplicação, transferência humana e medição de uso/erros.
- Áudio recebido/respondido, telefonia, monitoramento, backup e critérios comerciais antes de vender a outros clientes.
- Limpeza do projeto Vercel extra `console`, sujeita à aprovação humana exigida pela CLI.

**Próxima prioridade:** número piloto e infraestrutura de produção; depois texto real de ponta a ponta.

Leia `CONTINUIDADE_PARA_OUTRA_IA.md` para arquitetura, testes e limites do que já funciona.

# Estado do Winp Atendimento

**Data:** 15/12/2026  
**Status:** em andamento — piloto web ativo; canais oficiais pendentes.

## Verificação pública de 15/12/2026

- O assistente respondeu HTTP 200. O status indicou piloto web ativo e WhatsApp, telefonia e chamadas pelo WhatsApp aguardando ativação.
- O painel em workers.dev exibiu o formulário de login e a demonstração. Sem sessão, a lista de empresas e o dashboard com UUID de teste redirecionaram para o login.
- O POST vazio em /login/entrar retornou 303 com erro de origem quando o cabeçalho Origin estava ausente e erro de campos com a origem correta. Ambas as respostas indicaram no-store e não gravaram cookies.
- O Supabase Auth respondeu HTTP 200 na consulta de configurações com a chave publicável. Ainda falta confirmar uma sessão administrativa no painel publicado, abrir a Central e sair.
- O webhook recusou o GET sem token com HTTP 403. Esse resultado não confirma a entrega de eventos assinados. Ainda falta validar o número piloto, a resposta, a deduplicação, a transferência humana e a medição.
- A política do token de implantação limita a edição aos dois Workers e vence em 12/01/2027. Nenhum novo deploy ou ajuste de DNS nesta verificação.

## Publicado na Cloudflare em 13/12/2026

- [Assistente](https://winp-atendimento.winpsistemas.workers.dev/assistente) e [status](https://winp-atendimento.winpsistemas.workers.dev/api/status). O chat web respondeu ao teste via Workers AI.
- [Painel](https://winp-atendimento-console.winpsistemas.workers.dev/login). O formulário e a demonstração retornaram HTTP 200. As rotas de empresa sem sessão redirecionaram para o login.
- No preview local com Supabase de produção, o administrador acessou o dashboard e a Central e saiu da sessão. Atendimento em piloto e outros três módulos desabilitados.
- Supabase configurado nos dois Workers. O webhook em `/api/public/whatsapp/webhook` devolveu o desafio de teste e recusou a consulta sem token. POST ainda indisponível (503). O token de verificação foi definido apenas no Worker de atendimento.
- A conta não listou zonas. DNS preservado. Os endereços de 11/12 abaixo são históricos.

- Meta criou o app Winp Sistemas AI Atendimento no portfólio WINP AI Systems e confirmou a assinatura automática de messages v27.0. O recebimento de mensagens reais depende das credenciais e da ativação do canal.
- O painel publicado agora usa POST em /login/entrar e distingue falhas de origem, preenchimento, credenciais, limite e serviço. O Supabase registrou HTTP 400 por credenciais inválidas às 19h22 de Brasília, antes do novo formulário (9238f0d). Nenhuma sessão pública foi confirmada após a atualização. Verificar o POST, os cookies e o acesso à Central sem expor valores.

## Integrações

- [App Meta 1494590928705303](https://developers.facebook.com/apps/1494590928705303/dashboard/?business_id=1477509101156037) no portfólio WINP AI Systems (1477509101156037). A Meta indicava empresa não verificada e app não publicado. Termos da plataforma e da Cloud API aceitos. Não criar outro app.
- Callback https://winp-atendimento.winpsistemas.workers.dev/api/public/whatsapp/webhook. O GET de verificação funcionou. Falta confirmar o POST assinado, a assinatura da conta empresarial correta e a entrega real.
- Na Cloudflare, o Worker recebeu SUPABASE_URL, SUPABASE_SECRET_KEY e META_VERIFY_TOKEN. O painel recebeu a configuração pública do Supabase no build e SUPABASE_SECRET_KEY no servidor. Faltam META_APP_SECRET no Worker, META_ACCESS_TOKEN e OPENAI_API_KEY nos serviços que os utilizam. Conferir versões e modelo antes de ativar.

## Histórico

- Assistente web respondeu perguntas reais de teste e explicou corretamente que WhatsApp e telefonia ainda não estão ativos.
- Migração de cadastro de empresa aplicada ao Supabase de desenvolvimento; função e coluna verificadas. Nenhuma empresa real foi criada.
- Publicações verificadas ao vivo em 11/12/2026: `atendimento.winp.com.br` (piloto web ativo, webhook em HTTP 503 sem segredos), `app.atendimento.winp.com.br/demo/dashboard` (demonstração LUCOF) e `/login` (desabilitado sem Supabase de produção).
- **Testado localmente (sem canal real conectado):** fluxo completo de WhatsApp texto multiempresa e base modular da plataforma **Winp Sistemas AI** implementados no código — migrations `20261211000700_whatsapp_outbound_and_handoff.sql` e `20261211000800_platform_modules.sql` (`tenant_modules` com `atendimento`, `agenda`, `gestao`, `contabilidade`), motor OpenAI + envio oficial Meta Cloud API (`src/whatsapp-ai.ts`, `src/meta-client.ts`, `src/webhook.ts`) e Central de conversas + Integrações + gestão de módulos no painel (`console/app/empresa/`). Passaram **31 testes locais** (12 do Worker + 19 do painel/PGlite), lint, TypeScript e verificação de formatação.
- **Meta for Developers verificado ao vivo em 11/12/2026:** a conta já possui dois portfólios — `Agenda Sorriso` (verificado, com 1 app publicado e App Review em andamento; não tocar) e `WINP AI Systems` (0 apps vinculados, pronto para receber o novo app separado da Winp).
- Runbook operacional de produção documentado em `PRODUCAO_WINP.md` para conta dedicada `winpsistemas@gmail.com`.

## Pendente

- Validar login no painel publicado. Configurar credenciais oficiais Meta e OpenAI nos serviços correspondentes antes de ativar o canal.

- Número piloto escolhido: (62) 99333-8686. A Meta bloqueou o cadastro porque o número pertence a uma conta WhatsApp Business em outro portfólio sem acesso administrativo para a sessão usada. Identificar o administrador e solicitar acesso antes de planejar qualquer migração. Não houve confirmação por SMS nem transferência.
- Validação real de ponta a ponta (ida e volta) no número piloto: IA, deduplicação, transferência humana e medição de uso/erros.
- Áudio recebido/respondido, telefonia, monitoramento, backup e critérios comerciais antes de vender a outros clientes.
- Limpeza do projeto Vercel extra `console`, sujeita à aprovação humana exigida pela CLI.

**Próxima prioridade:** login em produção e acesso ao portfólio do número piloto.

Leia `CONTINUIDADE_PARA_OUTRA_IA.md` para arquitetura, testes e limites do que já funciona.

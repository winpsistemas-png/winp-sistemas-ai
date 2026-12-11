# Estado do Winp Atendimento

**Data:** 11/12/2026  
**Status:** em andamento — piloto web ativo; canais oficiais pendentes.

## Publicado

- Página e assistente web: <https://atendimento.winp.com.br/assistente>
- Demonstração do painel: <https://app.atendimento.winp.com.br/demo/dashboard>
- Worker: `winp-atendimento` (Cloudflare)
- Painel: `winp-atendimento-console` (Vercel)

## Confirmado

- Assistente web respondeu perguntas reais de teste e explicou corretamente que WhatsApp e telefonia ainda não estão ativos.
- Migração de cadastro de empresa aplicada ao Supabase de desenvolvimento; função e coluna verificadas. Nenhuma empresa real foi criada.
- Publicações verificadas ao vivo em 11/12/2026: `atendimento.winp.com.br` (piloto web ativo, webhook em HTTP 503 sem segredos), `app.atendimento.winp.com.br/demo/dashboard` (demonstração LUCOF) e `/login` (desabilitado sem Supabase de produção).
- **Testado localmente (sem canal real conectado):** fluxo completo de WhatsApp texto multiempresa e base modular da plataforma **Winp Sistemas AI** implementados no código — migrations `20261211000700_whatsapp_outbound_and_handoff.sql` e `20261211000800_platform_modules.sql` (`tenant_modules` com `atendimento`, `agenda`, `gestao`, `contabilidade`), motor OpenAI + envio oficial Meta Cloud API (`src/whatsapp-ai.ts`, `src/meta-client.ts`, `src/webhook.ts`) e Central de conversas + Integrações + gestão de módulos no painel (`console/app/empresa/`). Passaram **31 testes locais** (12 do Worker + 19 do painel/PGlite), lint, TypeScript e verificação de formatação.
- **Meta for Developers verificado ao vivo em 11/12/2026:** a conta já possui dois portfólios — `Agenda Sorriso` (verificado, com 1 app publicado e App Review em andamento; não tocar) e `WINP AI Systems` (0 apps vinculados, pronto para receber o novo app separado da Winp).
- Runbook operacional de produção documentado em `PRODUCAO_WINP.md` para conta dedicada `winpsistemas@gmail.com`.

## Pendente

- Configurar variáveis na Vercel (`winp-atendimento-console`) e publicar o painel atualizado. O Supabase de produção, as oito migrations, o admin Winp e o tenant `winp` já estão configurados.
- Configurar variáveis na Vercel (`winp-atendimento-console`) e republicar o painel e o Worker.
- Número piloto escolhido: (62) 99333-8686. Criar o app Meta próprio da Winp (sem reutilizar Agenda Sorriso) e conectar o número quando o ambiente publicado estiver pronto.
- Validação real de ponta a ponta (ida e volta) no número piloto: IA, deduplicação, transferência humana e medição de uso/erros.
- Áudio recebido/respondido, telefonia, monitoramento, backup e critérios comerciais antes de vender a outros clientes.
- Limpeza do projeto Vercel extra `console`, sujeita à aprovação humana exigida pela CLI.

**Próxima prioridade:** número piloto e infraestrutura de produção; depois texto real de ponta a ponta.

Leia `CONTINUIDADE_PARA_OUTRA_IA.md` para arquitetura, testes e limites do que já funciona.

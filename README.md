# Winp Atendimento

Aplicativo independente da marca Winp para atendimento por IA em empresas de diferentes setores. A página oferece uma demonstração com IA e um canal web da assistente da própria Winp. **WhatsApp, áudio e telefonia ainda não estão conectados ao serviço.**

## Projeto integrado

- Raiz: Worker Cloudflare que serve a página pública em `atendimento.winp.com.br`. O webhook valida a assinatura Meta e envia mensagens de texto ao RPC Supabase quando os segredos e um canal de piloto estiverem configurados.
- `console/`: painel Next.js do projeto WINP AI Systems enviado pelo usuário, com login Supabase, agentes, conhecimento, RLS e prévia textual. Consulte `console/README.md` para executar e validar.
- A base de empresas de `console/` (Supabase) é a fonte operacional. O D1 inicial está vazio, desconectado do Worker e guardado apenas para reversão; `migrations/0001_core.sql` não deve ser aplicado novamente.
- A migração `console/supabase/migrations/20261210000500_whatsapp_ingest.sql` foi aplicada ao projeto **de desenvolvimento** `winp-ai-systems-dev` em 10/12/2026. O fluxo de texto foi testado localmente com PGlite e transporte simulado, sem mensagens reais.
- A migração `console/supabase/migrations/20261210000600_company_provisioning.sql` prepara o cadastro de empresa com responsável confirmado e foi aplicada ao mesmo ambiente de desenvolvimento. O painel de produção não tem autenticação Supabase configurada.
- O fluxo de texto e envio oficial estão implementados no código local, mas aguardam publicação e validação real. Áudio e telefonia seguem pendentes.

## Desenvolvimento

`npm install`, `npm run check`, `npm test`, `npm run dev`. `npm run deploy` publica somente o Worker `winp-atendimento`; o domínio `atendimento.winp.com.br` deve ser vinculado separadamente.

## Estado operacional

O endpoint `/api/status` informa o modo e o estado dos canais. A demonstração usa Workers AI com cenários fictícios e não dispara WhatsApp ou telefonia. A assistente da Winp em `/assistente` explica o serviço real e encaminha propostas ao WhatsApp comercial público. Perguntas são enviadas ao modelo para resposta, mas não são gravadas no banco. Há limite aproximado por visitante e global, além da franquia diária do provedor. O canal web ainda não é uma caixa de entrada com histórico persistente ou transferência automática.

## Banco e webhook

O webhook da Meta fica em `/api/public/whatsapp/webhook`. No código local, o fluxo de texto valida assinatura HMAC, ingere a mensagem de forma idempotente, usa a base confirmada da empresa para gerar resposta com OpenAI, envia pela Meta Cloud API, registra uso e permite transferência humana. No Worker publicado, o canal continua inativo até configurar os segredos, publicar o código atualizado e conectar o número piloto. Áudio e telefonia ainda não estão implementados.

## Publicação

Página pública: https://atendimento.winp.com.br. Worker: `winp-atendimento`. Demonstração do painel: https://app.atendimento.winp.com.br/demo/dashboard. O DNS, o certificado HTTPS e a navegação foram conferidos. Painel Next.js: projeto Vercel `winp-atendimento-console`. O acesso da equipe está desabilitado até configurar a conexão Vercel com o Supabase de produção e validar o login no endereço publicado. Os endereços padrão do Vercel continuam protegidos pela autenticação da plataforma. Execute `npm run check:all` para verificar os dois componentes.

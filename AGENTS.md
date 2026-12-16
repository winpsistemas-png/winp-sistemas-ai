# Winp Sistemas AI — orientação para agentes de código

Leia `CONTINUIDADE_PARA_OUTRA_IA.md`, `PROJETO_STATUS.md` e `PLANO.md` antes de editar qualquer arquivo.

- **Regra obrigatória de continuidade:** ao concluir qualquer etapa, migração, deploy ou mudança estrutural, **atualize sempre `CONTINUIDADE_PARA_OUTRA_IA.md` e `PROJETO_STATUS.md`** com o que foi feito, o estado real de produção e o próximo passo exato. O usuário continua o projeto a partir de outros computadores e depende desse registro atualizado.
- Preserve a separação entre o Worker da raiz (`public/` + `src/`), o painel em `console/` e o isolamento multiempresa com RLS no Supabase (`winp-sistemas-prod`).
- Mantenha a stack única na conta oficial da Winp (Cloudflare Workers, Supabase, Brevo, Meta, OpenAI/Workers AI). Não reutilize contas, bancos ou o app Meta do Agenda Sorriso / Lucof.
- Não introduza credenciais, senhas, tokens ou sessões no código, documentação, testes ou commits. Use `console/.env.example` apenas como modelo.
- Execute `npm run format:check` e `npm run check:all` após alterações pertinentes.
- Diferencie demonstração web ativa de WhatsApp oficial, áudio, telefonia e alertas reais pendentes.
- Antes de publicar, confirme a conta Cloudflare correta (`Winpsistemas@gmail.com`) e valide as rotas no endereço final.

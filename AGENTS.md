# Winp Atendimento — orientação para agentes de código

Leia `CONTINUIDADE_PARA_OUTRA_IA.md`, `PROJETO_STATUS.md` e `PLANO.md` antes de editar.

- Preserve a separação entre o Worker da raiz, o painel em `console/` e as empresas no Supabase.
- A Winp será o primeiro tenant operacional. O app Meta do Agenda Sorriso pertence a outro projeto e não deve ser reutilizado.
- Não introduza credenciais ou sessões no código, documentação, testes ou commits. Use `console/.env.example` apenas como modelo.
- Execute `npm run check:all` e `npm run format:check` após alterações pertinentes.
- Diferencie demonstração web ativa de WhatsApp, áudio, telefonia e login de produção ainda pendentes.
- Antes de publicar, confirme o projeto Cloudflare ou Vercel correto e valide a experiência no endereço final.

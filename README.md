# Winp Sistemas AI — Atendimento

[Comando para continuar no trabalho](COMANDO_CHAT_TRABALHO.txt) · [Estado e bloqueios](PROJETO_STATUS.md)

Plataforma multiempresa da Winp para atendimento com IA. O repositório reúne o Worker Cloudflare que atende os canais e o painel Next.js usado pela equipe.

## Estado do projeto

- O projeto Supabase de produção `winp-sistemas-prod`, na região São Paulo, está ativo com as oito migrations aplicadas, cadastro administrativo e tenant `winp` provisionados.
- O módulo **Atendimento** está marcado como piloto. Agenda, Gestão e Contabilidade permanecem desativados.
- O número piloto escolhido é **(62) 99333-8686**. A integração real com WhatsApp ainda precisa ser conectada e validada de ponta a ponta.
- O repositório GitHub é privado. Nenhuma credencial ou segredo de produção deve ser commitado.
- Em 13/12/2026, o acesso restrito aos Workers `winp-atendimento` e `winp-atendimento-console` foi validado. A conta não listou zonas. O DNS permanece intacto. Os dois Workers estão publicados na Cloudflare. Consulte [o assistente](https://winp-atendimento.winpsistemas.workers.dev/assistente) e [o painel da equipe](https://winp-atendimento-console.winpsistemas.workers.dev/login).

## Estrutura

- `src/`: Worker, página pública, webhook Meta e integração com o serviço de IA.
- `console/`: painel Next.js e migrations do Supabase.
- `test/`: testes do Worker.
- `PROJETO_STATUS.md`: estado detalhado, verificações e próximos passos.
- `PRODUCAO_WINP.md`: runbook para configuração e publicação.

## Desenvolvimento

Use Node.js compatível com os projetos e execute na raiz:

```bash
npm ci
npm run check:all
npm run dev
```

Para rodar o painel, siga [`console/README.md`](console/README.md). Configure os valores locais em arquivos `.env.local` conforme os exemplos; nunca use credenciais reais no Git.

## Próximos passos

1. Validar a sessão autenticada no endereço público do painel. O login e a saída já foram testados no preview local com o Supabase de produção.
2. Conectar o número piloto à Meta Cloud API usando segredos armazenados nos serviços de produção.
3. Validar mensagens reais de ida e volta, deduplicação, transferência humana e registro de uso.
4. Manter os demais módulos desativados até a validação e aprovação de cada etapa.

## Painel na Cloudflare

Em `console/`, defina `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` (chave publicável) no ambiente de build. Execute `npm run build:vinext` e `npm run start:vinext -- --host 127.0.0.1`. Use Node 24.22 ou superior da série 24 para atender ao requisito de `cf`. O build local passou em 24.14.1.

No preview com o Supabase de produção, `/login` exibiu o formulário e `/demo/dashboard` abriu. Sem sessão, `/empresa` e o dashboard com UUID da Winp redirecionaram para `/login`. Para validar o acesso, entre com o administrador, confira a empresa e os módulos e encerre a sessão.

- O Worker usa `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `META_APP_SECRET`, `META_VERIFY_TOKEN`, `META_ACCESS_TOKEN` e `OPENAI_API_KEY` para o fluxo completo.
- O painel usa `SUPABASE_SECRET_KEY` e `META_ACCESS_TOKEN` no servidor para envio humano e `OPENAI_API_KEY` para prévia de texto. A URL do Supabase pode vir da configuração pública.
- Ambos leem `META_GRAPH_API_VERSION` e `OPENAI_TEXT_MODEL`. Mantenha segredos fora do build do cliente e do Git.

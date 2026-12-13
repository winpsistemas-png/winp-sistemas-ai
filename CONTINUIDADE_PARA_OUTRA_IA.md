# Continuidade do Winp Atendimento

Atualização de 13/12/2026. A fonte de continuidade entre computadores é a branch `main` do [GitHub privado](https://github.com/winpsistemas-png/winp-sistemas-ai). Copie [o comando para o chat do trabalho](COMANDO_CHAT_TRABALHO.txt). Consulte primeiro [o estado verificado](PROJETO_STATUS.md) e o [README](README.md). O histórico, o plano e o roteiro de produção contêm etapas anteriores e referências à Vercel.

## Retomada em outro computador

- Confira a pasta e a branch antes de editar. Use `git status -sb`, `git fetch origin` e `git log -1 --oneline`. Só avance com `git pull --ff-only` quando não houver alterações locais conflitantes.
- Em uma cópia nova use Node 24.22 ou superior da série 24, `npm ci` e `npm --prefix console ci`. Rode `npm run check:all`, `npm run format:check` e o build vinext descrito no README.
- A autenticação GitHub e as sessões dos painéis precisam estar disponíveis no computador de destino. Os arquivos DPAPI pertencem ao usuário Windows original. Não os transfira. O token restrito original vence em 12/01/2027. Não use OAuth amplo do Wrangler.
- O arquivo pessoal Winp AI.txt da Área de Trabalho não faz parte do projeto versionado. Não o use para importar segredos.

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

## Produção atual

- Supabase `winp-sistemas-prod` em São Paulo. Oito migrations aplicadas, 14 tabelas públicas com RLS, cadastro público desativado. Administrador e tenant Winp provisionados. Atendimento em piloto, demais módulos desativados.
- Cloudflare hospeda o Worker e o painel vinext. A zona winp.com.br não apareceu nessa conta. Não altere DNS até conferir a zona e os registros existentes.
- O chat web usa Workers AI. A integração WhatsApp ainda depende da Meta e da OpenAI. A assinatura do webhook não comprova entrega de mensagens.

## Ordem de trabalho

1. Validar uma sessão real na versão publicada do painel. O login local funcionou. O novo formulário de produção ainda precisa de confirmação.
2. Resolver o acesso ao portfólio que já detém o número piloto. Não há evidência de qual seja o proprietário. Não desconectar o telefone nem alterar o Agenda Sorriso.
3. Configurar credenciais legítimas, vincular o canal ao tenant correto e validar o fluxo completo. Consulte PROJETO_STATUS.md antes de executar.

**Critério para chamar o WhatsApp operacional:** uma mensagem de teste chega ao número piloto, aparece no painel da empresa correta, recebe resposta enviada pela API oficial, pode ser assumida por uma pessoa e não se repete se a Meta reenviar o webhook. Testar também erro do modelo e falha no envio.

## Decisões e limites

- O primeiro cliente interno é a **Winp**. O produto futuro continua multiempresa; não criar um segundo backend isolado para ela.
- A IA web usa Cloudflare Workers AI (`@cf/google/gemma-4-26b-a4b-it`), com limites aproximados por visitante e globais. A franquia gratuita não é garantia de disponibilidade para operação comercial.
- A prévia textual do painel usa código OpenAI, porém não há `OPENAI_API_KEY` configurada na publicação. Não apresentar essa prévia como ativa.
- Os projetos anteriores da Vercel são históricos. Não os altere durante a retomada.
- O repositório de origem tinha um `.env.local` temporário criado pela CLI Vercel e ignorado pelo Git. A revisão automática bloqueou sua remoção. **Esta cópia de entrega não inclui o arquivo.**

## Como continuar com segurança

- Trabalhe nesta pasta com `npm ci` na raiz e `npm --prefix console ci`. Não copie `.env.local`, tokens, cookies, arquivos `.vercel` ou a fixture local de autenticação de outro computador.
- Execute `npm run check:all` e `npm run format:check` antes de publicar. `npm run format` padroniza o código.
- Consulte `console/.env.example` para nomes de variáveis. Obtenha credenciais no ambiente de destino, em campos protegidos. Nunca coloque valores em commits, documentação ou chat.
- Publique cada serviço no Worker correspondente da Cloudflare, depois de testar e confirmar o destino.
- Não declare WhatsApp, áudio, chamadas ou painel de equipe operacionais apenas por build aprovado ou HTTP 200: confirme o fluxo real de ponta a ponta.

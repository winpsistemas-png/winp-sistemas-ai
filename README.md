# Winp Sistemas AI — Atendimento

Plataforma multiempresa da Winp para atendimento com IA. O repositório reúne o Worker Cloudflare que atende os canais e o painel Next.js usado pela equipe.

## Estado do projeto

- O projeto Supabase de produção `winp-sistemas-prod`, na região São Paulo, está ativo com as oito migrations aplicadas, cadastro administrativo e tenant `winp` provisionados.
- O módulo **Atendimento** está marcado como piloto. Agenda, Gestão e Contabilidade permanecem desativados.
- O número piloto escolhido é **(62) 99333-8686**. A integração real com WhatsApp ainda precisa ser conectada e validada de ponta a ponta.
- O repositório GitHub é privado. Nenhuma credencial ou segredo de produção deve ser commitado.
- A conta Cloudflare nova da Winp ainda não tem projetos. Worker, DNS e publicação do painel nessa infraestrutura continuam pendentes.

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

1. Configurar e publicar o Worker e o painel nas contas da Winp.
2. Conectar o número piloto à Meta Cloud API usando segredos armazenados nos serviços de produção.
3. Validar mensagens reais de ida e volta, deduplicação, transferência humana e registro de uso.
4. Manter os demais módulos desativados até a validação e aprovação de cada etapa.

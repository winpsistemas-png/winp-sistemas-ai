# Winp Atendimento — plano de implantação

> Atualização de 13/12/2026. Consulte [o estado atual](PROJETO_STATUS.md) antes de usar este roteiro histórico. Os dois serviços estão na Cloudflare. Não repetir o provisionamento nem aplicar migrations já executadas.

## Objetivo

Criar um aplicativo independente, em `atendimento.winp.com.br`, para vender e operar atendimento por IA em empresas de vários setores. Cada empresa terá sua própria configuração, número e dados. A Winp faz a implantação assistida.

## Entregas e critérios

- [x] Projeto, Worker e banco próprios, sem compartilhar dados com Winp Gestão ou Agenda Sorriso.
- [x] Página comercial e demonstração interativa identificada como demonstração, sem simular integração ativa.
- [x] Captação de interessados pelo WhatsApp comercial público da Winp, com proposta inicial de piloto assistido.
- [ ] Painel por empresa, com autenticação, isolamento, Central de conversas e encaminhamento para humano. Esquema, RLS, Central e envio humano prontos e testados localmente; falta produção Supabase e validação publicada.
- [ ] WhatsApp oficial: receber e responder texto (fluxo implementado e testado localmente com OpenAI + Meta Cloud API; falta canal/número real); receber áudio, transcrever e responder com áudio (pendente). Testar com número real de piloto antes de anunciar como ativo.
- [ ] Telefonemas (chamadas via WhatsApp e/ou via operadora/telefonia): implementar e validar com provedor e elegibilidade próprios. **Requisito obrigatório antes de comercializar:** texto, áudio e telefonema precisam suprir o atendimento real da própria Winp.
- [ ] Privacidade, retenção, consentimento aplicável, trilha de auditoria, backup (Supabase Pro) e limites de uso por empresa.
- [ ] Cobrança, contratos e comercialização do Atendimento IA somente após validação completa na Winp e custos medidos.
- [ ] Pós-comercialização: integração modular dos outros serviços da Winp Sistemas AI (`Agenda`, `Gestão` e `Contabilidade`) sobre o mesmo núcleo multiempresa (`tenant_modules`).

## Arquitetura

Página pública independente em Cloudflare Workers, com subdomínio próprio. O painel operacional veio do projeto WINP AI Systems e está em `console/`, com Next.js, Supabase Auth e PostgreSQL/RLS. Supabase é a fonte dos dados das empresas. O D1 inicial permanece vazio e desconectado. O motor operacional terá integrações oficiais (Meta WhatsApp Cloud API, provedor de telefonia e modelos de IA). Configurações e credenciais de cada cliente ficam no servidor, isoladas por empresa. Canal humano recebe conversas escaladas.

## Fusão dos projetos

- [x] Trazer a base Next.js ao mesmo repositório sem arquivos de credenciais, caches ou dependências do ZIP.
- [x] Unificar a marca visível do painel com Winp Atendimento.
- [x] Conectar o webhook Cloudflare ao RPC Supabase por um fluxo assinado e idempotente, desativando a escrita em D1. Validado localmente e com migração no ambiente de desenvolvimento; segredos oficiais ainda não configurados.
- [x] Publicar a demonstração do painel em `app.atendimento.winp.com.br` e ligar a navegação pública à demonstração.
- [ ] Configurar banco e autenticação de produção antes de oferecer acesso da equipe.
- [ ] Validar login, RLS e isolamento no ambiente publicado, sem usar contas fictícias em produção.

## Primeiro cliente: Winp

Objetivo: a Winp usar o serviço antes da distribuição. O mesmo código e banco multiempresa serão usados para os próximos clientes; a Winp será a primeira empresa cadastrada, com regras e dados próprios.

- [x] Trocar as respostas roteirizadas da página por uma conversa real com modelo de IA, contexto limitado e dados demonstrativos identificados. Resposta real conferida no navegador.
- [x] Limitar consumo e tratar indisponibilidade da IA sem fingir que houve resposta.
- [x] Publicar um canal web da IA da Winp para explicar o produto e encaminhar propostas à equipe; validado no navegador.
- [x] Preparar cadastro seguro de novas empresas no painel e aplicar migração no banco de desenvolvimento. Nenhuma empresa real cadastrada.
- [ ] Criar ambiente operacional da Winp, autenticação própria e informações aprovadas para o agente.
- [ ] Conectar o número oficial escolhido para piloto por WhatsApp Cloud API; receber, responder e registrar texto com transferência humana.
- [ ] Depois validar áudio de entrada e saída, e chamadas por provedor próprio.
- [ ] Medir uso, erros, custo e qualidade durante o piloto antes de ativar outra empresa.

Validação: testes de entrada e segurança, build, conversa observada no navegador e, para cada canal oficial, mensagem ou chamada de teste confirmada nos dois sentidos. Reversão: versões anteriores do Worker e do painel podem ser restauradas; não alterar canais existentes antes de teste com o número de piloto.

## Riscos e reversão

- O domínio novo exige DNS e rota próprios; nenhuma rota atual será alterada.
- Custos de mensagens, IA e telefonia não serão assumidos sem orçamento explícito.
- A demonstração não envia mensagens reais. Se a publicação apresentar falha, reverter o Worker novo ou remover apenas a rota do subdomínio.
- Não usar dados nem credenciais do Agenda Sorriso ou Winp Gestão no aplicativo novo.

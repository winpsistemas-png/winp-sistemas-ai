# Winp Atendimento — painel operacional

Este aplicativo veio do projeto `WINP AI Systems` fornecido pelo usuário e integra o mesmo repositório da página pública. A base Supabase é a fonte de dados operacional. Os arquivos locais de credenciais e contas de teste do ZIP original não foram copiados para o repositório.

A migração `20261210000500_whatsapp_ingest.sql` adiciona canais e ingestão textual idempotente. Foi aplicada ao projeto de desenvolvimento `winp-ai-systems-dev` em 10/12/2026; a checagem remota confirmou a tabela, a função, RLS e zero mensagens. Isso não conecta um número oficial nem habilita respostas automáticas. A demonstração do painel está publicada em `https://app.atendimento.winp.com.br/demo/dashboard`, com dados fictícios e sem login de equipe até configurar Supabase de produção.

A migração `20261210000600_company_provisioning.sql` adiciona código único de empresa e cadastro restrito ao administrador da plataforma, com responsável que já tenha acesso confirmado. Foi aplicada ao banco de desenvolvimento em 10/12/2026; nenhuma empresa real foi cadastrada. No painel publicado, o formulário aparece apenas quando a autenticação de produção estiver configurada e um administrador autorizado fizer login.

SaaS multiempresa de atendimento em português brasileiro. O piloto LUCOF usa dados fictícios. Produção atualizada em 11/12/2026: projeto Supabase `winp-sistemas-prod` com oito migrations aplicadas, 14 tabelas públicas protegidas por RLS, signup público desativado, conta `winpsistemas@gmail.com` como `platform_admin` e tenant `winp` provisionado. O painel atualizado ainda não foi publicado nem validado no endereço final.

## Executar no Windows

Use Node.js 24 e npm. No PowerShell, abra a pasta deste repositório.

```powershell
npm.cmd ci
npm.cmd run dev -- --hostname 127.0.0.1
```

Abra [http://127.0.0.1:3000](http://127.0.0.1:3000). A demonstração usa o tema do sistema operacional e funciona sem credenciais. O acesso da equipe está em `/login`.

## Qualidade

```powershell
npm.cmd run lint
npm.cmd test
npm.cmd run build
```

O teste de banco aplica a migration a um PostgreSQL embutido (PGlite) com a interface mínima de identidade do Supabase. Ele cobre acesso anônimo, isolamento de empresas, permissões dos três papéis e rejeição de relacionamentos cruzados. A verificação de sessão real requer Supabase Auth.

## Supabase de desenvolvimento

Com Docker ativo, inicie a stack local com `npx.cmd supabase start`. Em uma instância local descartável, aplique a migration antes dos testes com `npx.cmd supabase migration up --local`. Como alternativa, aplique a migration em um projeto Supabase dedicado a desenvolvimento.

Copie `.env.example` para `.env.local`. Preencha `NEXT_PUBLIC_SUPABASE_URL` com a URL da API e `NEXT_PUBLIC_SUPABASE_ANON_KEY` com a chave pública (publishable ou anon) e reinicie o Next.js. A aplicação usa a chave pública com RLS e a sessão individual. Desabilite o cadastro público ao configurar um projeto de desenvolvimento hospedado.

Crie os usuários de teste em Authentication → Users. No editor SQL de desenvolvimento, crie uma empresa fictícia e use os IDs reais desses usuários para associar os papéis. Substitua os marcadores pelos UUIDs do ambiente.

```sql
insert into public.tenants (name) values ('LUCOF — teste') returning id;
insert into public.memberships (tenant_id, user_id, role) values
  ('<id-empresa>', '<id-admin>', 'company_admin'),
  ('<id-empresa>', '<id-atendente>', 'attendant');
insert into public.platform_admins (user_id) values ('<id-super-admin>');
```

O super admin tem acesso ao diretório das empresas. Os dados operacionais exigem vínculo com a empresa. O administrador da empresa pode consultar os vínculos e registros administrativos da sua empresa. O atendente pode consultar seus próprios vínculos e os dados operacionais da empresa a que pertence. O provisionamento de papéis exige acesso administrativo ao banco.

## Teste de autenticação com Supabase real

1. Em um projeto dedicado a desenvolvimento, aplique a migration no SQL Editor.
2. Em Authentication → Users, crie três contas fictícias confirmadas, com senhas temporárias. Relacione os UUIDs aos papéis no arquivo `tests/auth-fixture.sql` e execute o SQL no projeto de desenvolvimento.
3. Configure a URL e a chave pública do mesmo projeto em `.env.local` e inicie a aplicação.
4. Copie `tests/auth.fixture.example.json` para `tests/auth.fixture.local.json`, que é ignorado pelo Git. Preencha os dois IDs de empresas do SQL, a URL e chave pública do Supabase, a URL local da aplicação e as três credenciais de teste. O Playwright usa o Edge instalado por padrão.

```powershell
$env:WINP_AUTH_FIXTURE = 'tests/auth.fixture.local.json'
npm.cmd run test:auth
```

O teste verifica login, persistência após recarregar, logout e negação de acesso por URL para os três papéis. Também verifica renovação de sessão pelo SDK e visibilidade do diretório e da auditoria pela API do Supabase.

## Progresso do Backlog

| ID    | Situação     | Evidência                                                                                                                                                      |
| ----- | ------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 01    | Concluído    | Projeto Next.js App Router, TypeScript, Tailwind e Git local. Lockfile npm, lint, build e execução local verificados.                                          |
| 02    | Concluído    | Cinco rotas navegadas no Edge em 390 px no tema escuro e 1400 px no tema claro. Dados fictícios identificados.                                                 |
| 03    | Concluído    | Migration aplicada do zero no PGlite. Seis testes passaram, incluindo a rejeição de vínculo entre empresas.                                                    |
| 04    | Concluído    | Login, persistência após recarregar, logout e isolamento dos três perfis verificados no Supabase hospedado. Renovação de sessão e políticas testadas pela API. |
| 05    | Concluído    | Criação e edição de agentes no Supabase, com nome, instruções, regras, tom e habilitação. Persistência e isolamento verificados com LUCOF e Empresa B.         |
| 06    | Concluído    | FAQs, catálogo e preços em reais com cadastro por empresa, consulta restrita ao tenant e fallback validado com dados fictícios da LUCOF.                       |
| 07    | Em andamento | Prévia textual integrada à base da LUCOF, fallback e cota no Supabase validados. Falta a chamada real com `OPENAI_API_KEY`.                                    |
| 08    | Parcial      | Webhook assinado e ingestão de texto conectados ao Supabase no código; falta ativar número oficial, segredos e testar o fluxo real.                            |
| 09–20 | Pendentes    | Envio de respostas, áudio, telefonia e demais itens ainda não foram entregues.                                                                                 |

## Registro de validação

Node.js 24.22.0, npm 11.19.1, Git 2.56.1 e Next.js 16.5.1 no Windows. O ESLint 9 foi fixado devido aos intervalos de versão aceitos pelos plugins do template.

Foram executados lint, testes e build pelos comandos acima e a aplicação foi iniciada com `npm.cmd run start -- --hostname 127.0.0.1 --port 3217`. No Edge, também foram verificados o redirecionamento de `/empresa` para `/login` sem configuração e a resposta HTTP 404 para seção inválida. Nessa primeira validação, o Docker e a configuração do Supabase ainda estavam indisponíveis.

### Validação da tarefa 04 em 10/12/2026

A migration de fundação foi aplicada em uma transação pelo SQL Editor do projeto hospedado `winp-ai-systems-dev`. O banco confirmou RLS nas 12 tabelas públicas. A execução manual pelo SQL Editor não registra a versão no histórico da CLI.

A suíte `npm.cmd run test:auth` passou para super admin, admin da empresa e atendente. Cada caso validou login no Edge, recarregamento, logout e bloqueio de acesso fora do escopo. Pela API, foram confirmadas a renovação de sessão e a visibilidade do diretório e da auditoria. As duas empresas e as três contas fictícias ficam disponíveis para repetir os testes no projeto de desenvolvimento. O arquivo local de credenciais da suíte e o arquivo de configuração da aplicação são ignorados pelo Git.

### Validação da tarefa 05 em 10/12/2026

A migration `20261210000200_agent_configuration.sql` foi aplicada pelo SQL Editor em `winp-ai-systems-dev`. A política de escrita autoriza apenas administradores da empresa e a API impede alteração do vínculo de um agente. Atendentes podem consultar o nome e o status no painel da própria empresa.

Lint, build e sete testes de banco local passaram. O teste `npm.cmd run test:agents` conferiu criação, alteração, habilitação, desabilitação e persistência após recarregar a página. Também verificou leituras e gravações fora da empresa pela API e a ausência de edição no painel do atendente. O assistente de teste da LUCOF foi gravado e terminou desabilitado.

Para repetir o teste, use o mesmo `WINP_AUTH_FIXTURE` da tarefa 04. Defina `WINP_APP_URL` se a aplicação estiver em uma URL diferente da registrada no arquivo de teste.

### Validação da tarefa 06 em 10/12/2026

A migration `20261210000300_knowledge_base.sql` foi aplicada pelo SQL Editor em `winp-ai-systems-dev`. Administradores cadastram e editam FAQs, catálogo e preços da própria empresa. O valor é armazenado em centavos de real. Atendentes consultam os registros da sua empresa.

A consulta retorna um registro confirmado quando tipo e título correspondem de forma inequívoca. A comparação desconsidera caixa e espaços nas extremidades. Para entradas sem resultado ou ambíguas, o painel informa que não encontrou informação confirmada e oferece encaminhamento humano. O disparo de transferência e a integração com OpenAI pertencem às etapas seguintes.

Lint, build e oito testes locais passaram. A suíte `npm.cmd run test:knowledge` validou cadastro, edição e consulta de FAQ, catálogo e preço fictício, fallback e bloqueios de acesso entre LUCOF e Empresa B no Supabase hospedado. Ela usa `WINP_AUTH_FIXTURE` e, opcionalmente, `WINP_APP_URL`, como o teste de agentes.

### Tarefa 07 — resposta textual

No painel autenticado, abra **Conhecimento → Testar resposta textual** como administrador. Selecione um agente, informe o tipo e título da fonte cadastrada e digite a pergunta. A prévia aceita agentes desabilitados para testar a configuração internamente.

A integração usa a API Responses no servidor. O modelo decide se a fonte pode responder à pergunta e escolhe a abertura. O servidor usa o conteúdo confirmado da própria empresa, incluindo o preço original, para compor o texto. A prévia limita o contexto às três perguntas anteriores e a resposta da API a 160 tokens. O Supabase reserva até 20 tentativas por empresa por dia UTC. A chamada tem timeout de oito segundos e não é reenviada automaticamente.

Adicione `OPENAI_API_KEY` ao arquivo `.env.local` da raiz do projeto. O arquivo é ignorado pelo Git. Para substituir o modelo padrão `gpt-5.4-mini`, defina `OPENAI_TEXT_MODEL` com um modelo que aceite Responses e Structured Outputs. Reinicie o servidor após alterar a configuração.

Para repetir o teste de ponta a ponta, carregue a configuração local de QA usada na tarefa 04. `WINP_EXPECT_OPENAI=1` exige uma resposta real da OpenAI.

```powershell
$env:WINP_AUTH_FIXTURE = 'tests/auth.fixture.local.json'
$env:WINP_APP_URL = 'http://127.0.0.1:3000'
$env:WINP_EXPECT_OPENAI = '1'
npm.cmd run test:text
```

Lint, build e 12 testes locais passaram. O teste no Supabase hospedado passou para fonte ausente, consulta fora da empresa e fallback sem chave. O teste local com transporte simulado cobre resposta confirmada, recusa, timeout e erro de limite da API. A chamada real ao provedor aguarda configuração da chave.

## Arquivos do marco

- `app/` contém a navegação, a demonstração LUCOF, o acesso da equipe e as telas por empresa.
- `lib/` e `proxy.ts` contêm as regras de acesso no servidor e renovação de sessão.
- `supabase/` contém configuração de desenvolvimento e migrations.
- `tests/rls.test.mjs` contém os cenários de isolamento.

A central neste marco lista conversas. Histórico, transferência humana, WhatsApp, OpenAI, telefonia e cobrança entram nas tarefas subsequentes. A próxima entrega é a resposta textual com a OpenAI (07).

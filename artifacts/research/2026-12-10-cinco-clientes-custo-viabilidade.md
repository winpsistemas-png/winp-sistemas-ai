# Viabilidade de custo: cinco clientes Winp Atendimento

Data da pesquisa: 10/12/2026. Valores são referências públicas, não uma fatura ou cotação. Impostos, câmbio e consumo real variam.

## Veredito

É viável iniciar com cinco empresas em uma única aplicação multiempresa, desde que cada uma tenha seu próprio número oficial e limites de consumo. A demonstração pode rodar gratuitamente. A operação comercial confiável pede orçamento fixo pequeno e reserva para mensagens, IA e voz; não se deve vender custo zero garantido.

## Estado atual

- Página Cloudflare e demonstração Next/Vercel publicadas em subdomínios Winp.
- Supabase de desenvolvimento possui migração de canais, eventos e ingestão textual, mas o painel publicado não tem autenticação de produção.
- Não há número Meta oficial, envio de respostas, processamento de áudios nem telefonia conectados.
- Logo, a estimativa abaixo é para o serviço após implementação e validação dessas etapas, não o custo de uma operação já ativa.

## Custos e limites

| Componente | Entrada gratuita | Para cinco clientes pagantes |
| --- | --- | --- |
| Cloudflare Worker | 100.000 requisições/dia no plano Free; 10 ms de CPU por requisição | Provavelmente suficiente para um piloto textual pequeno; medir uso e elevar se necessário. |
| Vercel Next.js | Hobby a US$ 0, destinado a uso pessoal e não comercial | Pro a partir de US$ 20/mês para o painel comercial, salvo se a equipe já estiver no Pro. |
| Supabase | 2 projetos ativos Free; 500 MB/projeto e 5 GB de saída; pausas por inatividade e sem backup automático | Pro a partir de US$ 25/mês com um projeto incluído. Um segundo projeto pago pode acrescentar cerca de US$ 10/mês. Usar um único banco com RLS para as cinco empresas. |
| Meta WhatsApp Cloud API | 1.000 mensagens de serviço entregues/mês por número empresarial | A partir da 1.001ª, referência Brasil: R$ 0,0350 por mensagem de serviço entregue em conta BRL. Templates de marketing custam mais; conferir cartão vigente e categoria na conta. |
| IA de texto | Sem franquia gratuita permanente garantida na API | Cobrança por tokens; medir mensagens reais e impor teto por empresa. Um modelo econômico pode custar centavos de dólar por mil respostas curtas, mas histórico/contexto aumentam o total. |
| Telefonia e voz | Testes gratuitos não substituem operação comercial | Exemplo Twilio Brasil: número local US$ 4,25/mês e entrada US$ 0,01/min; modelo de voz acrescenta custo por minuto. |

## Exemplos de WhatsApp de serviço

Premissa: cinco clientes, cada qual com um número próprio, destinatários brasileiros e apenas mensagens de serviço. IA e demais custos excluídos.

| Respostas entregues por cliente/mês | Cobrança Meta por cliente | Total dos cinco |
| ---: | ---: | ---: |
| 500 | R$ 0 | R$ 0 |
| 2.000 | R$ 35 | R$ 175 |
| 5.000 | R$ 140 | R$ 700 |

O limite é de mensagens, não de conversas. Envio de templates, mensagens internacionais, eventual classificação especial de provedor de IA e tarifas de intermediários mudam a conta. A política específica de “AI Providers” da Meta merece confirmação antes de vender uma assistente genérica; a proposta Winp é um agente de atendimento configurado para a empresa.

## Exemplo de chamadas

Cinco números locais Twilio e 100 minutos de chamadas recebidas por cliente/mês totalizam 500 minutos. Referência mensal: US$ 21,25 pelos números + US$ 5 de minutos recebidos + pelo menos US$ 25 para 500 minutos de modelo de voz a US$ 0,05/min = US$ 51,25, antes de recursos adicionais, impostos e câmbio. A voz deve ter plano próprio ou cobrança separada por minuto.

## Arquitetura e política comercial recomendadas

1. Uma instância de painel e um banco para as cinco empresas, com isolamento por tenant, RLS, número e credenciais por empresa.
2. Começar com WhatsApp textual e humano para exceções. Adicionar áudio assíncrono depois; chamadas somente em plano superior.
3. Medir por cliente mensagens entregues por categoria, tokens de IA, minutos de áudio e chamadas. Aplicar limites e alertas antes de exceder a franquia contratada.
4. Cobrar mensalidade base que cubra operação, suporte e hospedagem, mais franquia por canal e excedentes claros. Nunca depender de limites gratuitos para garantir atendimento 24/7 a clientes pagantes.
5. Para produção, usar Vercel Pro ou hospedagem comercial equivalente e Supabase Pro ou banco gerenciado equivalente. Manter ambiente de desenvolvimento separado. O Supabase Free atual já está ocupado por Agenda Sorriso e pelo projeto de desenvolvimento Winp; não há uma terceira vaga gratuita ativa para produção nessa conta.

## Bloqueios antes da venda operacional

| Bloqueio | Mitigação |
| --- | --- |
| Login de produção desabilitado | Criar banco de produção, aplicar migrações e validar autenticação/RLS. |
| Meta não conectado | Conectar número oficial por cliente, verificar webhooks e faturamento. |
| Respostas, áudio e chamada ausentes | Implementar por etapas e testar com números de piloto. |
| Custo variável sem medição | Registrar uso por tenant, criar cotas e alertas; bloquear ou cobrar excedente conforme contrato. |
| Dependência do Free | Proteger continuidade com plano comercial e backup antes dos clientes pagantes. |

## Fontes consultadas

- Cloudflare Workers limits: https://developers.cloudflare.com/workers/platform/limits/
- Vercel pricing: https://vercel.com/pricing
- Supabase pricing e billing: https://supabase.com/pricing e https://supabase.com/docs/guides/platform/billing-on-supabase
- Supabase free project pausing: https://supabase.com/docs/guides/platform/free-project-pausing
- Meta WhatsApp pricing: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing
- Meta AI Providers pricing policy: https://developers.facebook.com/documentation/business-messaging/whatsapp/pricing/ai-providers
- Rateio BRL do cartão Meta outubro 2026, reproduzido por fornecedor: https://vectalk.com.br/blog/en/whatsapp-api-pricing-brazil/
- OpenAI API pricing: https://developers.openai.com/api/docs/pricing
- Twilio Voice Brazil pricing: https://www.twilio.com/pt-br/voice/pricing/br

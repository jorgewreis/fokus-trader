# Revisão de plano, limites e termos — Alpaca Basic IEX

Revisão feita em 23/12/2026 para a fase 1 pessoal do Fokus Trader. Esta nota registra o que as fontes oficiais e os testes da conta confirmam e onde elas não concedem clareza suficiente. Não representa autorização da Alpaca para redistribuição de dados.

## Plano e cobertura técnica

| Item | Resultado | Base |
| --- | --- | --- |
| Preço do Basic | Gratuito para usuários da Trading API | Página oficial de planos, atualizada em 24/11/2026 |
| Real-time de ações | Feed IEX; não é SIP nem consolidado NYSE/Nasdaq | Página de planos e Market Data FAQ |
| WebSocket Basic | Até 30 símbolos simultâneos | Página oficial de planos |
| Histórico | Dados desde 2016; a tabela do Basic lista limitação descrita literalmente como “latest 15 minutes” | Página oficial de planos. A tabela não explica a direção exata da limitação; não presumir cobertura histórica da janela mais recente. Trades/barras ao vivo vêm do stream IEX separado |
| Chamadas históricas | 200 chamadas por minuto | Página oficial de planos; este número descreve chamadas históricas, não um limite universal confirmado para todos os endpoints REST |
| REST e WebSocket IEX | A conta usada na POC autenticou e respondeu com feed IEX; o worker recebeu trade e barra AAPL em sessão regular em 23/12/2026 | docs/alpaca-poc.md e snapshot do worker no VPS |
| Limite técnico da integração | O script rejeita listas acima de 30 símbolos. O worker ativo observado estava conectado a 1 símbolo (AAPL), com trade de 4 s e barra de 67 s de idade no instante da leitura | scripts/alpaca-iex-stream.mjs; observação em 23/12/2026 às 17:06 UTC |

O catálogo faz aproximadamente 35 chamadas históricas em cada atualização observada (3.418 instrumentos elegíveis divididos em lotes de 100), muito abaixo das 200 chamadas históricas/minuto documentadas, sem contar paginação adicional. A atualização ocorre a cada três horas. As solicitações da interface são individualmente limitadas pela aplicação.

O feed IEX contém atividade da Investors Exchange. Trades, candles e volumes IEX podem divergir da atividade e do preço consolidado de NYSE/Nasdaq. A aplicação identifica a origem como IEX e não combina feeds.

## Termos e licença

As fontes oficiais consultadas:

- [About Market Data API — planos Basic e Algo Trader Plus](https://docs.alpaca.markets/us/docs/about-market-data-api) — página identificada como atualizada em 24/11/2026.
- [Market Data FAQ](https://docs.alpaca.markets/us/docs/market-data-faq) — página identificada como atualizada em 21/09/2026; descreve IEX como uma única bolsa e a diferença em relação ao SIP.
- [Alpaca Terms and Conditions (PDF)](https://files.alpaca.markets/disclosures/library/TermsAndConditions.pdf) — o arquivo vinculado pela Alpaca apresentou metadados de criação em 31/08/2021 e não informa uma versão ou data efetiva no corpo extraído.

O PDF:

- Limita o uso dos serviços e conteúdo a fins pessoais e não comerciais.
- Diz que, para outros fins — incluindo disponibilizar o conteúdo a terceiros por uma aplicação própria — o usuário deve dar aviso escrito com 30 dias de antecedência; a Alpaca pode restringir ou desabilitar a conexão.
- Proíbe copiar, reproduzir, republicar, exibir publicamente, transmitir ou distribuir conteúdo para outro computador, servidor, site ou meio para publicação/distribuição ou finalidade comercial sem consentimento prévio e escrito.
- Declara que o serviço e conteúdo são destinados a residentes dos Estados Unidos. O titular confirmou nesta conversa que se cadastrou na Alpaca informando um endereço dos Estados Unidos; o endereço não foi armazenado. Os acordos específicos associados à conta não foram inspecionados no painel e a confirmação não substitui a leitura desses acordos.

As páginas públicas revisadas não especificam uma licença afirmativa e detalhada para manter um cache privado no VPS, transformar dados em candles/indicadores ou guardar dados derivados. A página de planos também não descreve requisitos específicos de atribuição para este caso. Por isso, a conclusão é:

1. Acesso técnico Basic/IEX está comprovado e a integração fica limitada a uso pessoal, não comercial, de um único usuário.
2. O ambiente de homologação permanece atrás de Basic Auth. Nenhum acesso para terceiros, distribuição, revenda, exportação ou exposição pública de dados está autorizado por esta revisão.
3. Permissão para armazenamento/derivação persistentes e aplicabilidade dos termos à residência da titularidade da conta continuam **não confirmadas**. Não ampliar esses usos com base apenas no plano gratuito; obter resposta escrita da Alpaca ou revisar os acordos específicos da conta antes de ampliar a distribuição ou retenção.
4. A atribuição visível “Alpaca IEX” é mantida por clareza da origem, embora a obrigação contratual específica de atribuição não tenha sido localizada nas fontes listadas.

### Perguntas para confirmação escrita da Alpaca

- O Basic permite que o titular use a API em um app web hospedado em seu próprio VPS, acessível somente pelo mesmo titular com Basic Auth?
- Qual cache ou retenção privada é permitida? O app pode armazenar métricas de volume calculadas e candles agregados? Por quanto tempo?
- Quais regras se aplicam à exibição de trades, candles e indicadores derivados, e que atribuição é obrigatória?
- Qual acordo atual rege a conta e a elegibilidade por país de residência? O PDF público de 2021 é substituído por algum termo mais novo da conta?
- Que aviso, contrato ou plano será exigido antes de abrir acesso a outra pessoa?

## Estado do Fokus Trader

- Chaves permanecem somente no ambiente do servidor.
- WebSocket IEX e consultas REST usam a origem IEX; máximo de 30 símbolos configurável no worker.
- A aplicação está isolada por autenticação HTTP no Nginx e não oferece contas a terceiros.
- A restrição de homologação a um único usuário reduz o escopo de distribuição; não é uma confirmação de direito de cache/derivação.
- A POC observou trade e barra ao vivo para AAPL durante o pregão regular; isto comprova o funcionamento naquele instante, não garante latência, continuidade ou precisão de consolidação.
- Não manter cópias de candles completos nem exportar dados de mercado. O catálogo derivado atual permanece em arquivo privado no servidor, e os candles são agregados sob demanda; rever essa persistência antes de ativar indicadores, retenções maiores ou dados compartilhados.

## Evidências de conta

docs/alpaca-poc.md contém o teste REST/WebSocket de credenciais e feed IEX. O titular confirmou que se cadastrou com endereço dos Estados Unidos, sem que o endereço seja guardado nesta documentação. No VPS, o snapshot do worker indicou connected, AAPL subscrito, trade IEX de 4 segundos e barra IEX de 67 segundos no momento da leitura (23/12/2026 17:06 UTC). Após a atualização da integração, o systemd reiniciou o processo, confirmou a subscrição IEX de AAPL e recebeu trade em 23/12/2026 às 17:40 UTC. Os valores de credenciais não são registrados.

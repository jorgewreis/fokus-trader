# Especificação oficial — Fokus Trader fase 1

Esta especificação é o espelho versionado das decisões do projeto. A página de [definição no Notion](https://app.notion.com/43e6af4c510981f1bedee51eb125fd62) mantém o histórico de respostas; as decisões consolidadas abaixo prevalecem sobre anotações antigas em conflito.

## Objetivo e limites

- Aplicação web responsiva, em português, para uso pessoal do criador.
- Primeira fase focada em gráficos, análise de mercado, sinais, estratégias e operações simuladas.
- Cobertura planejada: ações listadas na NYSE e Nasdaq. A B3, pares de moedas, cripto e commodities ficam fora da fase 1.
- Nenhuma ordem real será enviada a uma corretora nesta fase.
- O IQ Option serve apenas como referência de experiência. A integração comunitária `iqoptionapi` não é uma API oficial nem contrato de dados do Fokus Trader.

## Dados de mercado

- Provedor escolhido: Alpaca Basic, com `feed=iex` forçado no servidor.
- A origem deve aparecer como IEX. O app não deve chamar esse feed de consolidado NYSE/Nasdaq nem misturá-lo com SIP.
- Segredos Alpaca ficam somente em variáveis de ambiente do servidor e nunca chegam ao navegador ou ao Git.
- A ingestão usa REST para candles históricos e últimas negociações, e WebSocket IEX para os símbolos prioritários. O plano Basic permite até 30 símbolos simultâneos; manter a subscrição dentro desse limite.
- A seleção de ativos deve considerar apenas ações ordinárias e ADRs cuja listagem principal seja NYSE ou Nasdaq. Excluir ETFs, opções e preferenciais. O catálogo pesquisável inclui todos os ativos elegíveis com barra na última sessão regular concluída e candles para pelo menos 80% das sessões concluídas nos 30 dias anteriores. Ordenar favoritos primeiro, depois mercados abertos e maior variação percentual; mostrar volume médio diário IEX e status da sessão com próximo horário quando disponível. Para até 100 linhas visíveis, atualizar preço e variação contra o último fechamento com trades IEX quando recentes; na ausência de trade recente, mostrar último fechamento e variação contra o pregão anterior com rótulo de fechamento.
- Não completar a lista com símbolos sem cobertura ou com dados atrasados. Mostrar hora de atualização e estados conectado, reconectando, atrasado e indisponível.
- O catálogo inicial é salvo no servidor e atualizado por timer systemd a cada três horas. A classificação de tipo usa os descritores de segurança no nome retornado pela Alpaca e ainda requer validação de cobertura dos casos não padronizados.
- Validar termos e licença para exibição, processamento, armazenamento e uso dos dados antes de ampliar acesso ou distribuição.
- A revisão pública da Alpaca Basic/IEX está em `docs/alpaca-basic-license-review.md`: uso pessoal e não comercial; termos não esclarecem explicitamente cache no VPS e dados derivados, e indicam restrição de residência. Manter homologação para um único usuário atrás de Basic Auth; não distribuir dados a terceiros nem ampliar retenção sem confirmar os acordos específicos da conta.

## Gráficos e candles

- Candles OHLCV japoneses em intervalos de 1, 2, 5 e 15 minutos, com até 30 dias de histórico.
- O intervalo de 2 minutos agrupa dois candles-base de 1 minuto, alinhados à abertura da sessão da bolsa. Preservar lacunas sem negociação; não fabricar preços.
- Na agregação, usar a abertura do primeiro candle, máxima/mínima dos extremos, fechamento do último e soma do volume.
- Exibir apenas o pregão regular, de 09:30 a 16:00, no fuso `America/New_York` com horário de verão.
- Usar o calendário autenticado da Alpaca para horários de abertura/fechamento por data, inclusive feriados e pregões curtos; filtrar candles pela sessão real em vez de presumir fechamento às 16:00.
- O relógio Alpaca informa pregão regular aberto/fechado e próximos horários. Quando fechado, a UI informa que pré/pós-mercado não foi confirmado, pois o relógio não separa essas sessões.
- Informar origem, último horário dos dados e estado de conexão. Distinguir vela fechada de vela em formação; sinais só podem usar candles fechados. A vela corrente agrega trades IEX recebidos pelo worker, é descartada em desconexão ou atraso e só é emitida como fechada após confirmação no histórico.

## Análise e sinais

- Indicadores iniciais: médias móveis, RSI, MACD, Bandas de Bollinger e volume. RSI/MACD em painéis separados; Bollinger sobre o gráfico.
- Detectar padrões de reversão, continuidade e combinações de candles.
- Sinais em lista cronológica, com ativo, horário, direção, indicadores envolvidos, explicação e confiança percentual com duas casas decimais.
- Confiança: 50% de condições atendidas e 50% da taxa histórica de acerto do backtest.
- Não repetir sinal enquanto a mesma condição permanecer verdadeira; pode gerar outro após a condição cessar e voltar.

## Estratégias e backtest

- Estratégias prontas com parâmetros ajustáveis e editor visual. Cada estratégia guarda nome, descrição, estado e configurações.
- Várias estratégias podem ficar ativas em modo demo. Editar uma estratégia aplica mudanças imediatamente, roda novo backtest e desativa/avisa se não alcançar os critérios configurados.
- Backtest de até 30 dias, mostrando total de operações, taxa de acerto, resultado simulado e maior sequência de perdas.
- Ativação automática segundo taxa mínima de acerto, lucro mínimo e máximo de perdas consecutivas configuráveis.
- Em conflito para o mesmo ativo e intervalo, priorizar maior taxa de acerto, depois maior resultado e depois menor sequência de perdas. Empate total bloqueia a execução e informa o motivo.

## Modo demo e risco

- Saldo inicial de demonstração: R$ 10.000,00. O saldo permanece em BRL.
- Compra/venda demo imediata, valor livre dentro do saldo e do limite por operação (padrão R$ 1.000,00); durações de 1, 2, 5 e 15 minutos.
- Resultado compara preço de entrada e preço no vencimento. Retorno padrão de 80%, ajustável por ativo; empate devolve o valor da operação.
- Limites padrão: perda diária de R$ 500,00 e 100 operações por dia, contando operações manuais e automáticas em conjunto. Limites são configuráveis.
- Ao atingir limite de risco, bloquear novas operações e pausar estratégias até o próximo dia; avisar o usuário.
- **Pendência bloqueante:** definir fonte, tolerância a atraso e comportamento da conversão USD/BRL. Não executar simulações de ativos em USD sem taxa válida e dentro da tolerância definida.

## Interface e persistência

- Início com mercados abertos, favoritos, saldo demo e sinais recentes. Menu: Mercados, Gráficos, Estratégias, Sinais, Histórico e Configurações.
- Busca por nome/símbolo, filtros por categoria, estado de mercado e favoritos. Favoritos limitados a dez e ordenados antes dos demais ativos; a lista de seleção deve ser atualizada a cada três horas.
- Mostrar estado do mercado quando disponível, variação percentual, preço, volume abreviado e próximo horário no fuso do usuário. Ocultar categorias vazias.
- O status regular de NYSE/Nasdaq usa o relógio de negociação da Alpaca; se não houver confirmação, mostrar estado indisponível. A fonte consultada não distingue pré/pós-mercado.
- Guardar sinais, operações demo e notificações por 30 dias. Exclusão manual do histórico exige confirmação e preserva configurações/estratégias. Não há exportação nem backup nesta fase.
- Painel de saldo mostra apenas o saldo atual. Variação e reset ficam em Configurações; reset exige confirmação e preserva histórico.
- Tema escuro inicial, layouts responsivos para desktop e celular, controles de operação demo acessíveis em telas pequenas e opções de acessibilidade configuráveis.

## Operação e segurança

- Hospedagem: Hostinger, no VPS do Fokus Cloud, com subdomínio [trader.fokuscloud.com.br](https://trader.fokuscloud.com.br). Manter o serviço e os dados da aplicação isolados do Fokus Cloud.
- O repositório `jorgewreis/fokus-trader` permanece público até a homologação final. Nunca versionar chaves, senhas, tokens nem dados pessoais.
- Ambiente de homologação atualmente protegido por autenticação HTTP no Nginx. TLS termina no Cloudflare e a conexão Cloudflare–origem usa TLS.
- Mostrar erros e indisponibilidade sem inventar cotações. Bloquear operações se os dados estiverem desatualizados além da tolerância aprovada. Reconectar com atraso progressivo; pausar estratégias até a conexão ficar estável.
- Sem cache de contingência para criar dados de mercado artificiais. Não alternar para outro provedor até validar cobertura e licença.

## Decisões ainda abertas

- Fonte USD/BRL definida: Frankfurter, taxa de referência diária baseada no BCE, sem chave de API; consultar a cada três horas e exibir a data efetiva. Avisar que pode haver atraso de um dia útil. Bloquear operações em USD se a cotação não estiver disponível ou tiver mais de 96 horas; arredondar o valor convertido para centavos e congelar taxa, fonte e data efetiva no registro de cada operação.
- Licença e condições específicas de exibição/processamento/armazenamento do Alpaca IEX para a implantação pretendida.
- Catálogo final de ativos elegíveis conforme dados e volumes observados.
- Métricas e critérios padrão definitivos das estratégias e parâmetros de indicadores.
- Persistência e retenção operacional por 30 dias para histórico, sinais e operações.

## Rastreabilidade no Linear

- [REI-898 — Consolidar especificação oficial da fase 1](https://linear.app/reis-developer/issue/REI-898/consolidar-especificacao-oficial-da-fase-1)
- REI-899 — validar termos/licença, plano e limites do provedor escolhido.
- REI-900 — registrar POC de cobertura e qualidade do provedor; Finnhub foi avaliado e substituído após a conta testada negar acesso a candles.
- REI-902 — arquitetura e modelo de domínio.
- REI-904 — estrutura responsiva e navegação.
- REI-905 — catálogo e seleção de ativos.
- REI-906 — feed Alpaca IEX e subscrições.
- REI-907–920 — sessões, candles, análise, demo, risco, histórico e preparação para uso.

## Atualizações de implementação

- Alpaca REST e WebSocket IEX autenticados no VPS; endpoint de candles de 30 dias validado com resposta real.
- Aplicação publicada em `trader.fokuscloud.com.br`, sob autenticação de homologação.
- Estratégias e simulações iniciais usam armazenamento local do navegador; não são compartilhadas entre dispositivos. As operações demo usam preço IEX recente, saldo BRL, duração de 1/2/5/15 minutos e liquidação por cotação IEX observada depois do vencimento. Não enviam ordens reais.

# POC Finnhub

Verificação feita em 23/12/2026 com a chave configurada localmente. O valor da chave não é registrado neste documento nem nos logs do teste.

## Resultados observados

| Recurso | Consulta | Resultado |
| --- | --- | --- |
| Estado de mercado | `stock/market-status`, exchange `US` | HTTP 200; `isOpen=false`, sessão `pre-market`, fuso `America/New_York` |
| Feriados | `stock/market-holiday`, exchange `US` | HTTP 200; 62 registros retornados |
| Catálogo NYSE | `stock/symbol`, MIC `XNYS` | HTTP 200; 2.909 registros |
| Catálogo Nasdaq | `stock/symbol`, MIC `XNAS` | HTTP 200; 5.686 registros |
| Candles AAPL | `stock/candle`, resoluções 1, 5 e D | HTTP 403; Finnhub respondeu “You don't have access to this resource.” |
| Cotação AAPL | `/quote` | HTTP 200; timestamp do último valor: 2026-12-22 21:00 UTC |

## Conclusão

A chave autentica e permite consultar estado, calendário, catálogos e o endpoint de cotação. O plano atual não autorizou o endpoint de candles testado. A cotação AAPL devolvida foi do fechamento anterior e estava mais de 16 horas atrasada no instante da consulta, durante o pré-mercado. Portanto, esta execução não comprovou acesso a candles intraday nem a cotações em tempo real.

Não ativar o gráfico nem classificar ativos como negociáveis com estes resultados. A integração de candles fica bloqueada até habilitar acesso no Finnhub ou selecionar outro plano/provedor. A lista de símbolos também precisa de filtragem de ações ordinárias/ADRs e seleção por volume médio dos últimos 30 dias antes de ser usada como lista de favoritos.

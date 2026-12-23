# Fokus Trader

Plataforma web de acompanhamento de mercados e simulação de operações, desenvolvida inicialmente para uso pessoal. A primeira fase considera ações dos mercados NYSE e Nasdaq; a B3 fica fora do escopo inicial.

## Estado da implementação

O repositório contém uma interface responsiva em português, endpoints Laravel para dados IEX e um worker Alpaca em tempo real. Não há cotações fictícias nem ordens reais. O plano da fase 1 é Alpaca Basic com feed IEX, que não representa o consolidado de todas as bolsas dos EUA. A autenticação REST e a inscrição WebSocket foram validadas no VPS.

Esta fase implementa uma experiência de simulação. Não há execução de ordens reais nem integração de corretora.

## Stack e execução local

- PHP 8.3+
- Laravel 13
- Node.js 20.19+ ou 22.12+
- Vite 8

```sh
composer install
cp .env.example .env
php artisan key:generate
npm install
npm run build
php artisan serve
```

Configure no `.env` a conexão de banco local antes de executar migrações. Não versione `.env` nem chaves de provedores.

Para iniciar o worker privado do feed IEX durante desenvolvimento, configure as credenciais Alpaca no `.env` e execute `npm run market:stream:alpaca -- AAPL,MSFT`. O worker grava o último estado de mercado em `storage/app/private` e reconecta quando o WebSocket cai. No VPS, ele está configurado como serviço systemd.

## Decisões e pendências

- Hospedagem: VPS Hostinger do Fokus Cloud, em [trader.fokuscloud.com.br](https://trader.fokuscloud.com.br), com autenticação de homologação.
- Repositório: `jorgewreis/fokus-trader`, público durante a homologação.
- Fonte da fase 1: Alpaca Basic, feed IEX, com credenciais mantidas no `.env` do servidor. Os dados não são consolidados NYSE/Nasdaq. Veja [docs/alpaca-poc.md](docs/alpaca-poc.md) e [docs/data-provider-options.md](docs/data-provider-options.md).
- Conversão USD/BRL e comportamento quando a cotação cambial estiver desatualizada precisam ser definidos junto à fonte de câmbio.

Veja [docs/phase-1-specification.md](docs/phase-1-specification.md) para o escopo funcional consolidado e [docs/architecture.md](docs/architecture.md) para a arquitetura atual.

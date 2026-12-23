# Fokus Trader

Plataforma web de acompanhamento de mercados e simulação de operações, desenvolvida inicialmente para uso pessoal. A primeira fase considera ações dos mercados NYSE e Nasdaq; a B3 fica fora do escopo inicial.

## Estado da implementação

O repositório contém o esqueleto Laravel 13, uma primeira interface responsiva em português e estados explícitos para dependências ainda não conectadas. O painel não apresenta cotações fictícias. A fase 1 adotará o plano Alpaca Basic com feed IEX; a cobertura é IEX em tempo real, não o consolidado de todas as bolsas dos EUA. A conexão com uma conta Alpaca ainda requer credenciais e validação real.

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

Para iniciar o worker privado do feed IEX durante desenvolvimento, configure as credenciais Alpaca no `.env` e execute `npm run market:stream:alpaca -- AAPL,MSFT`. O worker grava somente o estado de mercado em `storage/app/private` e reconecta quando o WebSocket cai. Para mantê-lo ativo em produção, há um exemplo de configuração do Supervisor em [deploy/supervisor/fokus-alpaca-iex.conf.example](deploy/supervisor/fokus-alpaca-iex.conf.example); ajuste o caminho e o usuário antes de instalá-lo.

## Decisões e pendências

- Hospedagem planejada: VPS Hostinger compartilhado com Fokus Cloud, usando banco e usuário dedicados.
- Repositório: `jorgewreis/fokus-trader`, público durante a homologação.
- A implantação requer definir o subdomínio, validar recursos do VPS e concluir configuração de produção.
- Fonte da fase 1: Alpaca Basic, feed IEX, com credenciais mantidas no `.env` do servidor. A lista de fontes e limites está em [docs/data-provider-options.md](docs/data-provider-options.md).
- Conversão USD/BRL e comportamento quando a cotação cambial estiver desatualizada precisam ser definidos junto à fonte de câmbio.

Veja [docs/architecture.md](docs/architecture.md) para as decisões iniciais e critérios que ainda bloqueiam dados reais.

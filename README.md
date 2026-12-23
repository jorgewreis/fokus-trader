# Fokus Trader

Plataforma web de acompanhamento de mercados e simulação de operações, desenvolvida inicialmente para uso pessoal. A primeira fase considera ações dos mercados NYSE e Nasdaq; a B3 fica fora do escopo inicial.

## Estado da implementação

O repositório contém o esqueleto Laravel 13, uma primeira interface responsiva em português e estados explícitos para dependências ainda não conectadas. O painel não apresenta cotações fictícias. A integração Finnhub depende de confirmação de licença e cobertura para os dados de ações dos EUA.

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

## Decisões e pendências

- Hospedagem planejada: VPS Hostinger compartilhado com Fokus Cloud, usando banco e usuário dedicados.
- Repositório: `jorgewreis/fokus-trader`, público durante a homologação.
- A implantação requer definir o subdomínio, validar recursos do VPS e concluir configuração de produção.
- Fonte planejada para dados de mercado: Finnhub, condicionada à validação da licença, cobertura e limites de uso.
- Conversão USD/BRL e comportamento quando a cotação cambial estiver desatualizada precisam ser definidos junto à fonte de câmbio.

Veja [docs/architecture.md](docs/architecture.md) para as decisões iniciais e critérios que ainda bloqueiam dados reais.

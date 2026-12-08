# Coup Online

Recriação digital multiplayer do clássico jogo de cartas **Coup**, fiel às regras oficiais, construída com **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Prisma ORM** e **MySQL**.

> **Jogue agora (Demo ao vivo):** [https://fantastic-blanchedalmond-wolf-37.hostingersite.com](https://fantastic-blanchedalmond-wolf-37.hostingersite.com)

![Coup Online — Salão da Corte](./public/preview-home.jpg)

## Principais Funcionalidades

- **Regras Oficiais do Coup (100% Fiéis):**
  - 2 a 6 jogadores, baralho da Corte com 15 cartas (3× Duque, Assassino, Capitão, Embaixador e Condessa) e Tesouro central.
  - Variante oficial para **2 jogadores** (1º jogador começa com 1 moeda).
  - Obrigatoriedade de **Golpe de Estado** ao iniciar o turno com **10+ moedas**.
  - Edge cases oficiais cobertos e testados: devolução das 3 moedas do Assassino se contestado e perder (vs. perda das moedas se bloqueado pela Condessa), morte dupla se o alvo contestar o Assassino e perder, janela de bloqueio para o alvo quando um terceiro contesta e falha, troca do Embaixador mantendo integridade das 15 cartas.
- **Arquitetura Server-Authoritative (Anti-Trapaça):**
  - O cliente **nunca** recebe cartas ocultas de adversários nem o baralho completo. Toda resposta passa pelo `sanitizeGameStateForViewer`.
- **Sala de Espera (Lobby ao Vivo):**
  - Visualize salas **Aguardando Jogadores** e **Em Andamento**, crie novas salas públicas ou privadas com código/link de convite.
- **Modo Espectador Controlado pelo Administrador:**
  - O Host decide na criação da sala — ou a qualquer momento nas configurações internas — se permite espectadores assistirem à mesa (desativar remove espectadores imediatamente).
- **Bots de IA para Demonstração Instantânea:**
  - Preencha vagas na sala com Bots ou clique em **"Jogar Agora contra Bots"** no Lobby para experimentar uma partida completa sozinho.
- **Sincronização Inteligente por Versão:**
  - Utiliza polling leve com `?sinceVersion=N` + estado canônico persistido no MySQL com *optimistic locking*, compatível com qualquer hospedagem Node.js/Next.js padrão. O transporte fica isolado em `src/lib/useRoomSync.ts` para fácil migração futura para Socket.IO ou provedores WebSocket.

## Stack Tecnológica

- **Framework:** Next.js 15 (App Router) + React 19 + TypeScript
- **Estilização & Animações:** Tailwind CSS v4 + Framer Motion + Lucide Icons
- **Banco de Dados:** MySQL + Prisma ORM (com fallback automático em memória para dev local sem banco)
- **Validação & Segurança:** Zod + Cookies assinados HMAC-SHA256 + bcryptjs
- **Testes:** Vitest (cobertura das regras oficiais do motor em `src/engine/`)

## Como Rodar Localmente

```bash
# 1. Instalar dependências
npm install

# 2. (Opcional) Subir MySQL local via Docker e configurar .env
cp .env.example .env
docker compose up -d
npx prisma db push

# Sem DATABASE_URL definida, o app inicia automaticamente em modo memória local!

# 3. Rodar testes unitários do motor do Coup
npm test

# 4. Iniciar servidor de desenvolvimento
npm run dev
```

Acesse [http://localhost:3000](http://localhost:3000).

## Variáveis de Ambiente & Deploy

Configure as variáveis de ambiente no seu provedor Node.js / Next.js:

- `DATABASE_URL`: string de conexão MySQL/MariaDB (`mysql://USUARIO:SENHA@HOST:PORTA/BANCO`)
- `AUTH_SECRET`: chave secreta aleatória (32+ bytes) para assinatura dos cookies de sessão
- `NEXT_PUBLIC_APP_URL` *(opcional)*: URL pública da aplicação usada nas metatags OpenGraph

Comandos padrão de produção:

```bash
npx prisma db push
npm run build
npm run start
```

## Aviso Legal

*Coup* é um jogo de cartas criado por Rikki Tahta e publicado pela Indie Boards & Cards. Este repositório é um projeto **educacional e de portfólio, sem fins comerciais**, utilizando interface e representações visuais 100% originais.

## Licença

Distribuído sob a licença [MIT](./LICENSE).

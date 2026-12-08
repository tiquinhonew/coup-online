# Coup Online

Recriação digital multiplayer do clássico jogo de cartas **Coup**, fiel às regras oficiais, construída com **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Prisma ORM** e **MySQL** — hospedada na **Hostinger**.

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
- **Sincronização Inteligente por Versão (Pronta para Hostinger):**
  - Utiliza polling leve com `?sinceVersion=N` + estado canônico persistido no MySQL com *optimistic locking*, compatível out-of-the-box com hospedagens Web/Node.js sem WebSocket de entrada. O transporte fica isolado em `src/lib/useRoomSync.ts` para fácil migração futura para Socket.IO ou Pusher/Ably.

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

## Deploy na Hostinger (Next.js + MariaDB/MySQL via Túnel SSH)

### Produção (no servidor da Hostinger)
No painel da aplicação Next.js da Hostinger, conecte ao banco **internamente** via `127.0.0.1:3306` (sem expor a porta 3306 para a internet):

- `DATABASE_URL="mysql://USUARIO:SENHA@127.0.0.1:3306/NOME_DO_BANCO"`
- `AUTH_SECRET="uma-chave-secreta-longa-e-aleatoria"`
- Build command: `npm run build` • Start command: `npm run start`.

> Se a senha tiver caracteres especiais (`@`, `#`, `%`, `?`), codifique-os em URL (ex.: `@` → `%40`).

### Rodar `prisma db push` / DBeaver localmente sem expor o banco
Com o acesso SSH habilitado no hPanel da Hostinger, abra um túnel SSH local na porta `13306`:

```bash
ssh -N -L 13306:127.0.0.1:3306 -p 65002 <SSH_USER>@<SSH_HOST>
```

Com o túnel aberto em um terminal, aponte o `.env` **local** para `127.0.0.1:13306` e execute:

```bash
npx prisma db push
```

No DBeaver, use a aba **SSH** apontando para o mesmo host/porta (`65002`) e conecte o banco em `127.0.0.1:13306`.

## Aviso Legal

*Coup* é um jogo de cartas criado por Rikki Tahta e publicado pela Indie Boards & Cards. Este repositório é um projeto **educacional e de portfólio, sem fins comerciais**, utilizando interface e representações visuais 100% originais.

## Licença

Distribuído sob a licença [MIT](./LICENSE).

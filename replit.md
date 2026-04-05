# Workspace

## Overview

pnpm workspace monorepo using TypeScript. Each package manages its own dependencies.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)

## Artifacts

### UP Cliente Mobile (`artifacts/mobile`)
- **Type**: Expo (React Native)
- **Source**: Cloned from https://github.com/vitorgomesc/UP-Cliente1
- **Description**: Food delivery app for end customers (UP Cliente)
- **Features**:
  - Splash screen animada com gradiente laranja
  - Autenticação via Supabase (login/registro)
  - Home com stories, banners em carrossel, categorias e listagem de restaurantes
  - Busca de restaurantes e produtos
  - Tela de restaurante com cardápio, adicionais e customizações
  - Carrinho de compras com gerenciamento de itens
  - Checkout com endereço, método de pagamento e revisão
  - Rastreamento de pedidos em tempo real com mapa
  - Histórico de pedidos com avaliação de entregadores
  - Perfil do usuário com gerenciamento de dados
- **Auth**: Supabase (`EXPO_PUBLIC_SUPABASE_URL`, `EXPO_PUBLIC_SUPABASE_ANON_KEY`)
- **Key deps**: expo-video, react-native-maps, @supabase/supabase-js, expo-linear-gradient, @expo-google-fonts/nunito

## Key Commands

- `pnpm run typecheck` — full typecheck across all packages
- `pnpm run build` — typecheck + build all packages
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API hooks and Zod schemas from OpenAPI spec
- `pnpm --filter @workspace/db run push` — push DB schema changes (dev only)
- `pnpm --filter @workspace/api-server run dev` — run API server locally
- `pnpm --filter @workspace/mobile run dev` — run Expo dev server

See the `pnpm-workspace` skill for workspace structure, TypeScript setup, and package details.

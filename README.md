# IABIO — painel web (frontend)

Painel do CRM com agente de IA de pré-atendimento no WhatsApp.
Consome a API do repositório [IABIO](https://github.com/Asafe-Escobar/IABIO) (`apps/api`).

Stack: Next.js 16 (App Router, Cache Components) + TypeScript strict + Tailwind 4 + shadcn/ui,
TanStack Query, openapi-fetch, socket.io-client, react-hook-form + Zod, MSW, Vitest.
Detalhes do produto e da API: ver `FRONT.md`.

## Rodando

```bash
pnpm install
cp .env.example .env.local        # ajuste NEXT_PUBLIC_API_URL
pnpm dev                          # http://localhost:3000
```

Sem a API rodando: `pnpm dev:mock` (gera `public/mockServiceWorker.js`, ignorado pelo git e nunca
enviado em produção, e liga `NEXT_PUBLIC_API_MOCKING`). Login simulado com
`admin@iabio.dev`, `gestor@iabio.dev` ou `atendente@iabio.dev`, senha `iabio123`.
A API precisa ter a origem do painel em `CORS_ORIGINS`.

## Scripts

| Script | O que faz |
| --- | --- |
| `pnpm typecheck` | `next typegen` + `tsc --noEmit` |
| `pnpm lint` | ESLint |
| `pnpm test` | Vitest + Testing Library (MSW no Node) |
| `pnpm build` | build de produção (sem nenhum código de mock) |
| `pnpm dev:mock` | dev com a API simulada (MSW) |
| `pnpm api:types` | regenera `src/lib/api/schema.d.ts` a partir de `../crm-whatsapp/apps/api/openapi.json` (ou `OPENAPI_PATH`) |

## Organização

- `src/lib/api`: tipos gerados (`schema.d.ts`, nunca editar à mão), aliases (`types.ts`), cliente tipado
  (`client.ts`: Bearer, 401 → fim da sessão, `unwrap` → `ApiError`).
- `src/lib/auth`: sessão em localStorage, JWT de 12 h sem refresh (expira → login), `AuthProvider`.
- `src/lib/realtime`: Socket.IO com `auth.token`; `session.expired` ou handshake `UNAUTHORIZED` → login;
  ao reconectar, recarrega as queries (não há replay). Eventos tipados em `events.ts`
  (`instance.updated` vem do `docs/contracts.md`, não do OpenAPI).
- `src/lib/navigation.ts`: telas e perfis (admin, manager, agent).
- `src/app/(app)`: telas autenticadas. Todo conteúdo de página vai dentro de `<PageGuard>`
  (o layout sempre renderiza `children`, exigência do Next).
- `src/mocks`: handlers MSW (browser via `src/instrumentation-client.ts`, Node nos testes).

# Plano do frontend

## Fonte da verdade
- Especificação do produto: `AGENTS.md` do repo IABIO (cópia local em `~/crm-whatsapp/AGENTS.md`), seções 1, 8 e 9.
- API: `~/crm-whatsapp/apps/api` (Fastify, rotas `/v1`, OpenAPI). Contratos: `~/crm-whatsapp/docs/contracts.md`.
- Tipos da API gerados do OpenAPI da API (`openapi-typescript`), salvos em `src/lib/api/schema.d.ts`. Nunca escrever tipos de resposta à mão.

## Stack
Next.js (App Router) + TypeScript strict + Tailwind + shadcn/ui, TanStack Query, socket.io-client, react-hook-form + Zod.
Produto em português do Brasil; código em inglês.

## Telas (seção 9 do AGENTS.md), na ordem
1. Login (JWT da API) e layout autenticado com navegação por perfil (admin, manager, agent).
2. Inbox estilo WhatsApp Web: lista de conversas, mensagens, resumo da IA fixado no topo, assumir conversa (takeover), enviar mensagem humana, tempo real por Socket.IO.
3. Kanban do funil (etapas `NEW` … `NURTURE`; `LOST`/`DISQUALIFIED` exigem motivo).
4. Ficha do lead: contato, oportunidade, qualificações, score, atribuição (anúncio de origem), histórico.
5. Fila de handoffs (aceitar).
6. Base de conhecimento (CRUD de documentos).
7. Usuários (admin).
8. Placeholders para Configuração do agente, Auditoria da IA e Saúde dos números (dependem de serviços ainda não construídos).

## Git
- Remoto: https://github.com/Asafe-Escobar/IABIO-FRONT. Nunca commitar nem dar push na `main` (protegida).
- Trabalho na branch `feat/web-app`; o orquestrador faz push e PR.
- Nada de segredos no repositório.

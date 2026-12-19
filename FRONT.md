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

### Formulário do cérebro e conectores (obrigatório)
Desenho em `~/crm-whatsapp/docs/onboarding-and-connectors.md`.
- **Formulário do cérebro**: assistente em etapas gerado a partir da definição que a API entrega (seções comuns + bloco do segmento: clínica, imobiliária, educação, genérico), com rascunho, progresso, upload de materiais e histórico de versões. Sem o formulário enviado, o painel mostra que a IA está desligada e leva o gestor até ele.
- **Configuração > Conectores**: cartões por conector (IA Claude com chave e modelos, embeddings, transcrição, WhatsApp, Meta, Google Ads, Google Calendar), status, botão Testar conexão, segredo sempre mascarado (só os 4 últimos caracteres). Seção **Servidores MCP**: cadastrar servidor, descobrir ferramentas, ligar/desligar cada uma, modo leitura ou ação.

## Decisões
- Sessão: o JWT (12 h, sem refresh) fica em `localStorage` para sobreviver a recarregar a página e sincronizar abas. Fica exposto a XSS: antes do deploy, configurar Content-Security-Policy (headers no `next.config.ts`) e não usar `dangerouslySetInnerHTML` com conteúdo de lead.
- Mocks (MSW) só entram com `NEXT_PUBLIC_API_MOCKING=enabled` (`pnpm dev:mock`); o build de produção não leva código de mock nem o service worker.

## Git
- Remoto: https://github.com/Asafe-Escobar/IABIO-FRONT (público). `main` protegida: só entra por pull request; nunca commitar nem dar push nela.
- Uma branch por bloco de trabalho, sempre separada:
  1. `feat/web-setup`: Next.js, Tailwind, shadcn/ui, cliente da API com tipos gerados, login e layout autenticado.
  2. `feat/web-inbox`: inbox e tempo real.
  3. `feat/web-pipeline`: kanban e ficha do lead.
  4. `feat/web-handoffs-knowledge`: fila de handoffs e base de conhecimento.
  5. `feat/web-admin`: usuários e telas provisórias.
  6. `feat/web-onboarding`: formulário do cérebro.
  7. `feat/web-settings`: configuração, conectores e MCP.
- Cada branch nasce da anterior (a primeira nasce da `main`): `git switch -c <nova>` a partir da branch do bloco anterior já commitado. Correções de bloco já entregue vão em `fix/...`.
- O agente não dá push: o orquestrador envia cada branch e abre um PR por bloco.
- Nada de segredos no repositório.

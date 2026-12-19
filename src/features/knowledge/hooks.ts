"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "@/lib/api";
import type { KnowledgeDoc } from "@/lib/api/types";

import { toKnowledgeBody, type KnowledgeDocValues } from "./schema";

export const knowledgeKeys = {
  all: ["knowledge-docs"] as const,
  list: (q: string) => [...knowledgeKeys.all, q] as const,
};

export function useKnowledgeDocs(q: string) {
  return useQuery({
    queryKey: knowledgeKeys.list(q),
    queryFn: ({ signal }) =>
      unwrap(api.GET("/v1/knowledge-docs", { params: { query: { limit: 100, ...(q ? { q } : {}) } }, signal })),
  });
}

export function useSaveKnowledgeDoc() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, values }: { id?: string; values: KnowledgeDocValues }) =>
      id
        ? unwrap(api.PATCH("/v1/knowledge-docs/{id}", { params: { path: { id } }, body: toKnowledgeBody(values) }))
        : unwrap(api.POST("/v1/knowledge-docs", { body: toKnowledgeBody(values) })),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: knowledgeKeys.all }),
  });
}

export function useToggleKnowledgeDoc() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (doc: Pick<KnowledgeDoc, "id" | "active">) =>
      unwrap(api.PATCH("/v1/knowledge-docs/{id}", { params: { path: { id: doc.id } }, body: { active: !doc.active } })),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: knowledgeKeys.all }),
  });
}

export function useDeleteKnowledgeDoc() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => unwrap(api.DELETE("/v1/knowledge-docs/{id}", { params: { path: { id } } })),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: knowledgeKeys.all }),
  });
}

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

export const UPLOAD_ACCEPT = ".pdf,.txt,.md,.csv,application/pdf,text/plain,text/markdown,text/csv";
export const UPLOAD_MAX_BYTES = 10 * 1024 * 1024;

/** Multipart upload: the API extracts the text into a new knowledge document. */
export function useUploadKnowledgeDoc() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (file: File) => {
      const form = new FormData();
      form.append("file", file);
      return unwrap(
        api.POST("/v1/knowledge-docs/upload", {
          // The route takes multipart/form-data (not described as a JSON body in the OpenAPI).
          body: form as never,
          bodySerializer: (body: unknown) => body as FormData,
        }),
      );
    },
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: knowledgeKeys.all }),
  });
}

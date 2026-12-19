"use client";

import { BookOpenIcon, Loader2Icon, PencilIcon, PlusIcon, SearchIcon, Trash2Icon, UploadIcon } from "lucide-react";
import { useDeferredValue, useRef, useState } from "react";
import { toast } from "sonner";

import { EmptyState, ErrorState, LoadingState } from "@/components/states/states";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { describeApiError } from "@/lib/api";
import type { KnowledgeDoc } from "@/lib/api/types";
import { actionErrorMessage } from "@/features/inbox/errors";
import { formatListTime } from "@/features/inbox/format";

import {
  UPLOAD_ACCEPT,
  UPLOAD_MAX_BYTES,
  useDeleteKnowledgeDoc,
  useKnowledgeDocs,
  useToggleKnowledgeDoc,
  useUploadKnowledgeDoc,
} from "./hooks";
import { KnowledgeDocDialog } from "./knowledge-doc-dialog";

/** "Base de conhecimento" (docs/design, Agente de IA): documents the AI consults. */
export function KnowledgeBase() {
  const [search, setSearch] = useState("");
  const q = useDeferredValue(search.trim());
  const docs = useKnowledgeDocs(q);
  const toggle = useToggleKnowledgeDoc();
  const remove = useDeleteKnowledgeDoc();
  const [editing, setEditing] = useState<{ doc: KnowledgeDoc | null } | null>(null);
  const [deleting, setDeleting] = useState<KnowledgeDoc | null>(null);
  const upload = useUploadKnowledgeDoc();
  const fileInput = useRef<HTMLInputElement>(null);

  const onFile = (file: File | undefined) => {
    if (!file) return;
    if (file.size > UPLOAD_MAX_BYTES) {
      toast.error("Arquivo grande demais", { description: "O limite é 10 MB." });
      return;
    }
    upload.mutate(file, {
      onSuccess: (doc) => toast.success(`“${doc.title}” adicionado à base.`),
      onError: (error) => toast.error("Não foi possível enviar o arquivo", { description: actionErrorMessage(error) }),
    });
  };

  return (
    <section aria-labelledby="kb-heading" className="space-y-4 rounded-2xl bg-card p-5">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h2 id="kb-heading" className="font-sans text-[17px] font-semibold">
            Base de conhecimento
          </h2>
          <p className="text-sm text-muted-foreground">
            O que a IA pode consultar para responder os leads. Arquivos: PDF com texto, TXT, MD ou CSV (até 10 MB).
          </p>
        </div>
        <div className="relative w-full sm:w-60">
          <SearchIcon className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Buscar documento"
            aria-label="Buscar documento"
            className="pl-9"
            maxLength={100}
          />
        </div>
        <input
          ref={fileInput}
          type="file"
          accept={UPLOAD_ACCEPT}
          className="sr-only"
          tabIndex={-1}
          aria-label="Arquivo para a base de conhecimento"
          onChange={(event) => {
            onFile(event.target.files?.[0]);
            event.target.value = "";
          }}
        />
        <Button variant="outline" disabled={upload.isPending} onClick={() => fileInput.current?.click()}>
          {upload.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : <UploadIcon aria-hidden />}
          Enviar arquivo
        </Button>
        <Button onClick={() => setEditing({ doc: null })}>
          <PlusIcon aria-hidden />
          Adicionar
        </Button>
      </div>

      {docs.isPending ? (
        <LoadingState rows={3} />
      ) : docs.isError ? (
        <ErrorState description={describeApiError(docs.error)} onRetry={() => void docs.refetch()} />
      ) : docs.data.items.length === 0 ? (
        <EmptyState
          icon={BookOpenIcon}
          title={q ? "Nenhum documento encontrado" : "Base vazia"}
          description={q ? "Tente outra busca." : "Adicione preços, serviços e políticas para a IA responder com precisão."}
        />
      ) : (
        <ul className="divide-y rounded-xl border">
          {docs.data.items.map((doc) => (
            <li key={doc.id} className="flex items-center gap-3 px-4 py-3">
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-semibold">{doc.title}</p>
                <p className="truncate text-xs text-muted-foreground">
                  {doc.active ? "Ativo" : "Inativo"} · atualizado {formatListTime(doc.updatedAt)} · {doc.content.length.toLocaleString("pt-BR")} caracteres
                </p>
              </div>
              <Switch
                checked={doc.active}
                disabled={toggle.isPending}
                aria-label={`${doc.active ? "Desativar" : "Ativar"} ${doc.title}`}
                onCheckedChange={() =>
                  toggle.mutate(doc, {
                    onError: (error) => toast.error("Não foi possível atualizar", { description: describeApiError(error) }),
                  })
                }
              />
              <Button variant="ghost" size="icon" aria-label={`Editar ${doc.title}`} onClick={() => setEditing({ doc })}>
                <PencilIcon aria-hidden />
              </Button>
              <Button variant="ghost" size="icon" aria-label={`Excluir ${doc.title}`} onClick={() => setDeleting(doc)}>
                <Trash2Icon aria-hidden />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <KnowledgeDocDialog open={editing !== null} doc={editing?.doc ?? null} onOpenChange={(open) => !open && setEditing(null)} />
      <AlertDialog open={deleting !== null} onOpenChange={(open) => !open && setDeleting(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Excluir &ldquo;{deleting?.title}&rdquo;?</AlertDialogTitle>
            <AlertDialogDescription>A IA deixa de usar este conteúdo. Esta ação não pode ser desfeita.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction
              onClick={() =>
                deleting &&
                remove.mutate(deleting.id, {
                  onSuccess: () => toast.success("Documento excluído."),
                  onError: (error) => toast.error("Não foi possível excluir", { description: describeApiError(error) }),
                })
              }
            >
              Excluir
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}

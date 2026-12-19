"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2Icon } from "lucide-react";
import { Controller, useForm } from "react-hook-form";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { describeApiError } from "@/lib/api";
import type { KnowledgeDoc } from "@/lib/api/types";

import { useSaveKnowledgeDoc } from "./hooks";
import { knowledgeDocSchema, type KnowledgeDocValues } from "./schema";

function FieldError({ id, message }: { id: string; message?: string }) {
  return message ? (
    <p id={id} className="text-sm text-destructive">
      {message}
    </p>
  ) : null;
}

function DocForm({ doc, onDone }: { doc: KnowledgeDoc | null; onDone: () => void }) {
  const save = useSaveKnowledgeDoc();
  const {
    register,
    control,
    handleSubmit,
    formState: { errors },
  } = useForm<KnowledgeDocValues>({
    resolver: zodResolver(knowledgeDocSchema),
    defaultValues: {
      title: doc?.title ?? "",
      content: doc?.content ?? "",
      sourceUrl: doc?.sourceUrl ?? "",
      active: doc?.active ?? true,
    },
  });

  const onSubmit = handleSubmit((values) =>
    save.mutate(
      { id: doc?.id, values },
      {
        onSuccess: () => {
          toast.success(doc ? "Documento atualizado." : "Documento adicionado à base.");
          onDone();
        },
        onError: (error) => toast.error("Não foi possível salvar", { description: describeApiError(error) }),
      },
    ),
  );

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="kb-title">Título</Label>
        <Input
          id="kb-title"
          {...register("title")}
          aria-invalid={Boolean(errors.title)}
          aria-describedby={errors.title ? "kb-title-error" : undefined}
        />
        <FieldError id="kb-title-error" message={errors.title?.message} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="kb-content">Conteúdo</Label>
        <Textarea
          id="kb-content"
          rows={10}
          {...register("content")}
          aria-invalid={Boolean(errors.content)}
          aria-describedby={errors.content ? "kb-content-error" : "kb-content-hint"}
        />
        <p id="kb-content-hint" className="text-xs text-muted-foreground">
          A IA usa este texto para responder dúvidas dos leads (preços, serviços, políticas).
        </p>
        <FieldError id="kb-content-error" message={errors.content?.message} />
      </div>
      <div className="space-y-2">
        <Label htmlFor="kb-url">Link de origem (opcional)</Label>
        <Input
          id="kb-url"
          type="url"
          placeholder="https://"
          {...register("sourceUrl")}
          aria-invalid={Boolean(errors.sourceUrl)}
          aria-describedby={errors.sourceUrl ? "kb-url-error" : undefined}
        />
        <FieldError id="kb-url-error" message={errors.sourceUrl?.message} />
      </div>
      <div className="flex items-center gap-3">
        <Controller
          control={control}
          name="active"
          render={({ field }) => <Switch id="kb-active" checked={field.value} onCheckedChange={field.onChange} />}
        />
        <Label htmlFor="kb-active">Ativo (a IA pode usar)</Label>
      </div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          Cancelar
        </Button>
        <Button type="submit" disabled={save.isPending}>
          {save.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
          Salvar
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Create (doc = null) or edit a knowledge document. */
export function KnowledgeDocDialog({
  open,
  doc,
  onOpenChange,
}: {
  open: boolean;
  doc: KnowledgeDoc | null;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{doc ? "Editar documento" : "Novo documento"}</DialogTitle>
          <DialogDescription>Conteúdo da base de conhecimento consultada pela IA.</DialogDescription>
        </DialogHeader>
        {open ? <DocForm key={doc?.id ?? "new"} doc={doc} onDone={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

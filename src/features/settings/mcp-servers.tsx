"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { Loader2Icon, PlugZapIcon, PlusIcon, RefreshCwIcon, ServerIcon, Trash2Icon } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";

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
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { describeApiError } from "@/lib/api";
import { actionErrorMessage } from "@/features/inbox/errors";

import { TestStatus } from "./connectors";
import {
  useCreateMcpServer,
  useDeleteMcpServer,
  useDiscoverMcpTools,
  useMcpServers,
  useTestMcpServer,
  useUpdateMcpServer,
  useUpdateMcpTool,
  type McpServer,
} from "./hooks";

export const mcpServerSchema = z.object({
  name: z.string().trim().min(1, "Informe um nome.").max(100),
  url: z
    .string()
    .trim()
    .max(2000)
    .refine((value) => /^https:\/\/\S+$/.test(value), "O servidor precisa ser HTTPS público (https://…)."),
  description: z.string().trim().max(1000),
  token: z.string().trim().max(4000),
});
type McpServerValues = z.infer<typeof mcpServerSchema>;

function NewServerDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  const create = useCreateMcpServer();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<McpServerValues>({
    resolver: zodResolver(mcpServerSchema),
    defaultValues: { name: "", url: "", description: "", token: "" },
  });
  const close = () => {
    reset();
    onOpenChange(false);
  };
  return (
    <Dialog open={open} onOpenChange={(next) => (next ? onOpenChange(true) : close())}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Novo servidor MCP</DialogTitle>
          <DialogDescription>Começa desligado. Depois descubra as ferramentas e ligue uma a uma.</DialogDescription>
        </DialogHeader>
        <form
          noValidate
          className="space-y-4"
          onSubmit={handleSubmit((values) =>
            create.mutate(
              { name: values.name, url: values.url, description: values.description || null, token: values.token || null },
              {
                onSuccess: () => {
                  toast.success("Servidor cadastrado.");
                  close();
                },
                onError: (error) => toast.error("Não foi possível cadastrar", { description: actionErrorMessage(error) }),
              },
            ),
          )}
        >
          <div className="space-y-1.5">
            <Label htmlFor="mcp-name">Nome</Label>
            <Input id="mcp-name" {...register("name")} aria-invalid={Boolean(errors.name)} />
            {errors.name ? <p className="text-sm text-destructive">{errors.name.message}</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mcp-url">URL</Label>
            <Input id="mcp-url" type="url" placeholder="https://" {...register("url")} aria-invalid={Boolean(errors.url)} />
            {errors.url ? <p className="text-sm text-destructive">{errors.url.message}</p> : null}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mcp-description">Quando usar</Label>
            <Textarea id="mcp-description" rows={3} {...register("description")} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="mcp-token">Token de acesso (opcional)</Label>
            <Input id="mcp-token" type="password" autoComplete="off" {...register("token")} />
          </div>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancelar
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : null}
              Cadastrar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ServerCard({ server }: { server: McpServer }) {
  const update = useUpdateMcpServer();
  const remove = useDeleteMcpServer();
  const test = useTestMcpServer();
  const discover = useDiscoverMcpTools();
  const tool = useUpdateMcpTool();
  const fail = (title: string) => (error: unknown) => toast.error(title, { description: actionErrorMessage(error) });

  return (
    <article className="rounded-2xl border bg-card p-5">
      <div className="flex flex-wrap items-start gap-3">
        <div className="min-w-0 flex-1">
          <h3 className="font-sans text-[15px] font-semibold">{server.name}</h3>
          <p className="truncate text-xs text-muted-foreground">{server.url}</p>
          {server.description ? <p className="mt-1 text-sm text-muted-foreground">{server.description}</p> : null}
          <p className="mt-1 text-xs text-muted-foreground">
            Token: {server.token.set ? `••••${server.token.last4 ?? ""}` : "não definido"} ·{" "}
            <TestStatus status={server.lastTestStatus} at={server.lastTestedAt} error={server.lastTestError} />
          </p>
        </div>
        <Switch
          checked={server.enabled}
          disabled={update.isPending}
          aria-label={`${server.enabled ? "Desligar" : "Ligar"} servidor ${server.name}`}
          onCheckedChange={(enabled) => update.mutate({ id: server.id, body: { enabled } }, { onError: fail("Não foi possível alterar") })}
        />
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        <Button
          size="sm"
          variant="outline"
          disabled={test.isPending}
          onClick={() =>
            test.mutate(server.id, {
              onSuccess: (result) =>
                result.lastTestStatus === "ok"
                  ? toast.success("Conexão ok.")
                  : toast.error("Falha na conexão", { description: result.lastTestError ?? undefined }),
              onError: fail("Não foi possível testar"),
            })
          }
        >
          {test.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : <PlugZapIcon aria-hidden />}
          Testar conexão
        </Button>
        <Button
          size="sm"
          variant="outline"
          disabled={discover.isPending}
          onClick={() =>
            discover.mutate(server.id, {
              onSuccess: (result) => toast.success(`Ferramentas atualizadas: ${result.added} novas, ${result.changed} alteradas.`),
              onError: fail("Não foi possível descobrir as ferramentas"),
            })
          }
        >
          {discover.isPending ? <Loader2Icon className="animate-spin" aria-hidden /> : <RefreshCwIcon aria-hidden />}
          Descobrir ferramentas
        </Button>
        <AlertDialog>
          <AlertDialogTrigger asChild>
            <Button size="sm" variant="ghost" className="ml-auto text-destructive">
              <Trash2Icon aria-hidden />
              Remover
            </Button>
          </AlertDialogTrigger>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle>Remover {server.name}?</AlertDialogTitle>
              <AlertDialogDescription>O servidor e as ferramentas deixam de ser usados pela IA.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={() => remove.mutate(server.id, { onError: fail("Não foi possível remover") })}>
                Remover
              </AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>
      </div>

      {server.tools.length ? (
        <div className="mt-4 overflow-x-auto rounded-xl border">
          <table className="w-full min-w-[520px] text-sm">
            <caption className="sr-only">Ferramentas de {server.name}</caption>
            <thead className="border-b bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">Ferramenta</th>
                <th scope="col" className="px-3 py-2 font-medium">Modo</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Ligada</th>
              </tr>
            </thead>
            <tbody>
              {server.tools.map((item) => (
                <tr key={item.id} className="border-b last:border-b-0">
                  <td className="px-3 py-2">
                    <p className="font-medium">{item.name}</p>
                    {item.description ? <p className="text-xs text-muted-foreground">{item.description}</p> : null}
                    {!item.available ? <p className="text-xs text-destructive">Indisponível no servidor</p> : null}
                  </td>
                  <td className="px-3 py-2">
                    <select
                      aria-label={`Modo de ${item.name}`}
                      value={item.mode}
                      disabled={tool.isPending}
                      onChange={(event) =>
                        tool.mutate(
                          { serverId: server.id, toolId: item.id, body: { mode: event.target.value as "read" | "action" } },
                          { onError: fail("Não foi possível alterar") },
                        )
                      }
                      className="h-8 rounded-md border bg-card px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                    >
                      <option value="read">Leitura</option>
                      <option value="action">Ação (passa pelo revisor)</option>
                    </select>
                  </td>
                  <td className="px-3 py-2 text-right">
                    <Switch
                      checked={item.enabled}
                      disabled={tool.isPending || (!item.available && !item.enabled)}
                      aria-label={`${item.enabled ? "Desligar" : "Ligar"} ${item.name}`}
                      onCheckedChange={(enabled) =>
                        tool.mutate({ serverId: server.id, toolId: item.id, body: { enabled } }, { onError: fail("Não foi possível alterar") })
                      }
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Nenhuma ferramenta descoberta ainda.</p>
      )}
    </article>
  );
}

export function McpServers() {
  const servers = useMcpServers();
  const [creating, setCreating] = useState(false);
  return (
    <section aria-labelledby="mcp-heading" className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        <div className="flex-1">
          <h2 id="mcp-heading" className="font-sans text-lg font-semibold">
            Servidores MCP
          </h2>
          <p className="text-sm text-muted-foreground">
            Ligam a IA aos sistemas da empresa (agenda, ERP, catálogo). Ferramentas começam desligadas.
          </p>
        </div>
        <Button onClick={() => setCreating(true)}>
          <PlusIcon aria-hidden />
          Novo servidor
        </Button>
      </div>
      {servers.isPending ? (
        <LoadingState rows={3} />
      ) : servers.isError ? (
        <ErrorState description={describeApiError(servers.error)} onRetry={() => void servers.refetch()} />
      ) : servers.data.length === 0 ? (
        <EmptyState icon={ServerIcon} title="Nenhum servidor MCP" description="Cadastre um servidor HTTPS público para dar novas ferramentas à IA." />
      ) : (
        <div className="space-y-4">
          {servers.data.map((server) => (
            <ServerCard key={server.id} server={server} />
          ))}
        </div>
      )}
      <NewServerDialog open={creating} onOpenChange={setCreating} />
    </section>
  );
}

"use client";

import { PlusIcon, Trash2Icon, XIcon } from "lucide-react";
import { useId, useState } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { useKnowledgeDocs } from "@/features/knowledge/hooks";

import type { FormField } from "./hooks";

type Value = unknown;
type Change = (value: Value) => void;

const INPUT_TYPES: Partial<Record<FormField["type"], string>> = {
  url: "url",
  email: "email",
  phone: "tel",
  time: "time",
};

function asArray<T>(value: Value): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

/** "k de N–M" from the schema's minItems/maxItems (tags and lists). */
export function itemsCounter(count: number, min?: number, max?: number): string | null {
  if (min !== undefined && max !== undefined) return `${count} de ${min}–${max}`;
  if (max !== undefined) return `${count} de ${max}`;
  if (min !== undefined) return `${count} (mínimo ${min})`;
  return null;
}

function TagsInput({ id, value, onChange, max, describedBy }: { id: string; value: Value; onChange: Change; max?: number; describedBy?: string }) {
  const [text, setText] = useState("");
  const items = asArray<string>(value);
  const add = () => {
    const item = text.trim();
    if (!item || items.includes(item) || (max !== undefined && items.length >= max)) return;
    onChange([...items, item]);
    setText("");
  };
  return (
    <div className="space-y-2">
      {items.length ? (
        <ul className="flex flex-wrap gap-1.5">
          {items.map((item) => (
            <li key={item} className="flex items-center gap-1 rounded-full bg-muted py-0.5 pr-1 pl-3 text-sm">
              {item}
              <button
                type="button"
                aria-label={`Remover ${item}`}
                onClick={() => onChange(items.filter((other) => other !== item))}
                className="rounded-full p-0.5 hover:bg-background focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <XIcon className="size-3.5" aria-hidden />
              </button>
            </li>
          ))}
        </ul>
      ) : null}
      <div className="flex gap-2">
        <Input
          id={id}
          value={text}
          aria-describedby={describedBy}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              add();
            }
          }}
          placeholder="Escreva e tecle Enter"
          maxLength={500}
        />
        <Button type="button" variant="outline" onClick={add} disabled={!text.trim()}>
          Adicionar
        </Button>
      </div>
    </div>
  );
}

function FilesInput({ value, onChange }: { value: Value; onChange: Change }) {
  const docs = useKnowledgeDocs("");
  const selected = asArray<{ name: string; ref: string }>(value);
  if (docs.isPending) return <p className="text-sm text-muted-foreground">Carregando documentos…</p>;
  if (docs.isError || docs.data.items.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Cadastre os materiais na Base de conhecimento (Agente de IA) e selecione-os aqui.
      </p>
    );
  }
  return (
    <ul className="space-y-1.5">
      {docs.data.items.map((doc) => {
        const checked = selected.some((item) => item.ref === doc.id);
        return (
          <li key={doc.id}>
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={checked}
                onChange={() =>
                  onChange(checked ? selected.filter((item) => item.ref !== doc.id) : [...selected, { name: doc.title, ref: doc.id }])
                }
                className="size-4 accent-primary"
              />
              {doc.title}
            </label>
          </li>
        );
      })}
    </ul>
  );
}

function ListInput({ field, value, onChange }: { field: FormField; value: Value; onChange: Change }) {
  const items = asArray<Record<string, Value>>(value);
  const full = field.maxItems !== undefined && items.length >= field.maxItems;
  return (
    <div className="space-y-3">
      {items.map((item, index) => (
        <fieldset key={index} className="space-y-3 rounded-xl border p-3">
          <div className="flex items-center justify-between">
            <legend className="text-sm font-medium">
              {field.label} {index + 1}
            </legend>
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={`Remover ${field.label} ${index + 1}`}
              onClick={() => onChange(items.filter((_, other) => other !== index))}
            >
              <Trash2Icon aria-hidden />
            </Button>
          </div>
          {(field.fields ?? []).map((sub) => (
            <FieldInput
              key={sub.key}
              field={sub}
              value={item[sub.key]}
              onChange={(next) => onChange(items.map((current, other) => (other === index ? { ...current, [sub.key]: next } : current)))}
            />
          ))}
        </fieldset>
      ))}
      <Button type="button" variant="outline" size="sm" disabled={full} onClick={() => onChange([...items, {}])}>
        <PlusIcon aria-hidden />
        Adicionar
      </Button>
    </div>
  );
}

/** One field of the brain form, drawn from the API definition (FormField.type). */
export function FieldInput({ field, value, onChange }: { field: FormField; value: Value; onChange: Change }) {
  const id = useId();
  const helpId = field.help ? `${id}-help` : undefined;
  const label = (
    <>
      {field.label}
      {field.required ? <span className="text-destructive"> *</span> : null}
    </>
  );

  let control: React.ReactNode;
  switch (field.type) {
    case "textarea":
      control = (
        <Textarea id={id} rows={4} value={typeof value === "string" ? value : ""} placeholder={field.placeholder} aria-describedby={helpId} onChange={(event) => onChange(event.target.value)} />
      );
      break;
    case "number":
      control = (
        <Input
          id={id}
          type="number"
          min={field.min}
          max={field.max}
          value={typeof value === "number" ? value : ""}
          placeholder={field.placeholder}
          aria-describedby={helpId}
          onChange={(event) => onChange(event.target.value === "" ? null : Number(event.target.value))}
        />
      );
      break;
    case "boolean":
      return (
        <div className="flex items-center gap-3">
          <Switch id={id} checked={value === true} onCheckedChange={onChange} aria-describedby={helpId} />
          <Label htmlFor={id}>{label}</Label>
          {field.help ? <p id={helpId} className="text-xs text-muted-foreground">{field.help}</p> : null}
        </div>
      );
    case "select":
      control = (
        <select
          id={id}
          value={typeof value === "string" ? value : ""}
          aria-describedby={helpId}
          onChange={(event) => onChange(event.target.value || null)}
          className="h-9 w-full rounded-md border bg-card px-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <option value="">Selecione…</option>
          {(field.options ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      );
      break;
    case "multiselect": {
      const selected = asArray<string>(value);
      return (
        <fieldset className="space-y-2" aria-describedby={helpId}>
          <legend className="text-sm font-medium">{label}</legend>
          <div className="flex flex-wrap gap-x-4 gap-y-1.5">
            {(field.options ?? []).map((option) => (
              <label key={option.value} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  className="size-4 accent-primary"
                  checked={selected.includes(option.value)}
                  onChange={() =>
                    onChange(selected.includes(option.value) ? selected.filter((item) => item !== option.value) : [...selected, option.value])
                  }
                />
                {option.label}
              </label>
            ))}
          </div>
          {field.help ? <p id={helpId} className="text-xs text-muted-foreground">{field.help}</p> : null}
        </fieldset>
      );
    }
    case "tags":
      control = (
        <>
          <TagsInput id={id} value={value} onChange={onChange} max={field.maxItems} describedBy={helpId} />
          <p className="text-xs text-muted-foreground tabular-nums" aria-live="polite">
            {itemsCounter(asArray(value).length, field.minItems, field.maxItems)}
          </p>
        </>
      );
      break;
    case "list":
      return (
        <div className="space-y-2">
          <p className="text-sm font-medium">{label}</p>
          {field.help ? <p id={helpId} className="text-xs text-muted-foreground">{field.help}</p> : null}
          <ListInput field={field} value={value} onChange={onChange} />
        </div>
      );
    case "files":
      return (
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium">{label}</legend>
          <FilesInput value={value} onChange={onChange} />
        </fieldset>
      );
    default:
      control = (
        <Input
          id={id}
          type={INPUT_TYPES[field.type] ?? "text"}
          value={typeof value === "string" ? value : ""}
          placeholder={field.placeholder}
          aria-describedby={helpId}
          onChange={(event) => onChange(event.target.value)}
        />
      );
  }

  return (
    <div className="space-y-2">
      <Label htmlFor={id}>{label}</Label>
      {control}
      {field.help ? (
        <p id={helpId} className="text-xs text-muted-foreground">
          {field.help}
        </p>
      ) : null}
    </div>
  );
}

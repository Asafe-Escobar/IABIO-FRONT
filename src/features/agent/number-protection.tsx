import { Card } from "./agent-form";

/** Fixed sending rules (AGENTS.md section 3.1); shown read-only, as in docs/design. */
const RULES: [string, string, boolean?][] = [
  ["Iniciar conversa com desconhecido", "Desligado", true],
  ["Follow-ups por lead", "2 em 72 h"],
  ["Horário de follow-up", "8h às 20h"],
  ["Tempo mínimo de resposta", "2 s + digitando"],
  ['Opt-out ("parar", "sair")', "Bloqueio permanente"],
];

export function NumberProtection() {
  return (
    <Card
      title="Proteção do número"
      aside={<span className="ml-auto rounded-md bg-success-soft px-2 py-0.5 text-xs font-medium text-success">Regras fixas</span>}
    >
      <p className="-mt-2 mb-2 text-sm text-muted-foreground">
        Estas regras valem para todo envio e só o administrador pode mudar.
      </p>
      <dl>
        {RULES.map(([label, value, danger]) => (
          <div key={label} className="flex justify-between gap-3 border-b py-2.5 text-sm last:border-b-0">
            <dt>{label}</dt>
            <dd className={danger ? "font-semibold text-destructive" : "font-semibold"}>{value}</dd>
          </div>
        ))}
      </dl>
    </Card>
  );
}

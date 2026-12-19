import type { HealthEvent, InstanceHealth } from "./hooks";

export function percent(value: number | null): string {
  if (value === null) return "—";
  return `${(value * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

export function timeConnected(days: number): string {
  return days >= 14 ? `${Math.floor(days / 7)} sem.` : `${days} ${days === 1 ? "dia" : "dias"}`;
}

export function statusLabel(instance: InstanceHealth): { label: string; className: string } {
  switch (instance.healthStatus) {
    case "healthy":
      return { label: "Saudável", className: "bg-success-soft text-success" };
    case "braked":
      return {
        label: `Freado ${Math.round((1 - instance.ramp.throttleFactor) * 100)}%`,
        className: "bg-warning-soft text-warning",
      };
    case "ramp":
      return { label: `Rampa · semana ${Math.floor(instance.daysConnected / 7) + 1}`, className: "bg-accent text-accent-foreground" };
    case "paused":
      return { label: "Pausado", className: "bg-red-100 text-red-700" };
    case "reserve":
      return { label: "Reserva aquecida", className: "bg-muted text-muted-foreground" };
  }
}

/** Row label of the ramp table: "Semana 1", "Semanas 3 e 4", "Após 1 mês". */
export function tierLabel(fromDay: number, nextFromDay: number | undefined): string {
  if (nextFromDay === undefined) return fromDay % 30 === 0 && fromDay > 0 ? `Após ${fromDay / 30} ${fromDay === 30 ? "mês" : "meses"}` : `A partir do dia ${fromDay + 1}`;
  if (fromDay % 7 !== 0 || (nextFromDay % 7 !== 0 && nextFromDay % 30 !== 0)) return `Dias ${fromDay + 1} a ${nextFromDay}`;
  const first = fromDay / 7 + 1;
  // A month boundary (day 30) closes week 4, as in docs/design.
  const last = nextFromDay % 7 === 0 ? nextFromDay / 7 : (nextFromDay / 30) * 4;
  return first === last ? `Semana ${first}` : last - first === 1 ? `Semanas ${first} e ${last}` : `Semanas ${first} a ${last}`;
}

const SIGNALS: Record<HealthEvent["signal"], (event: HealthEvent) => string> = {
  unanswered_rate: (event) =>
    `${percent(event.value)} sem resposta${event.threshold !== null ? `, acima do limite de ${percent(event.threshold)}` : ""}`,
  optout_rate: (event) => `${percent(event.value)} de opt-out${event.threshold !== null ? `, acima do limite de ${percent(event.threshold)}` : ""}`,
  send_failures: (event) => `${event.value ?? "Várias"} falhas de envio`,
  unexpected_disconnect: () => "queda de conexão inesperada",
  auth_error: () => "sessão do WhatsApp recusada",
  ramp_exceeded: () => "teto da rampa atingido",
};

const ACTIONS: Record<HealthEvent["actionTaken"], { text: string; className: string } | null> = {
  none: null,
  throttle: { text: "Ação: volume reduzido", className: "text-warning" },
  pause_followups: { text: "Ação: follow-ups pausados", className: "text-warning" },
  pause_sending_1h: { text: "Ação: envio pausado por 1 h", className: "text-destructive" },
  pause_instance: { text: "Ação: número pausado", className: "text-destructive" },
  queue_hold: { text: "Ação: mensagens seguradas na fila", className: "text-ai" },
  alert: { text: "Ação: gestor alertado", className: "text-ai" },
};

export function describeEvent(event: HealthEvent) {
  return { text: SIGNALS[event.signal](event), action: ACTIONS[event.actionTaken] };
}

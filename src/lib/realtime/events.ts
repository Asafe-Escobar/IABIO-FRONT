import type {
  Contact,
  Conversation,
  Handoff,
  Message,
  Opportunity,
  Qualification,
} from "@/lib/api/types";

/** WhatsApp instance status. Only defined in docs/contracts.md (not part of the OpenAPI). */
export type InstanceStatus = "DISCONNECTED" | "PAIRING" | "CONNECTED" | "PAUSED" | "BLOCKED_OR_LOGGED_OUT";

/** Payload of `instance.updated`. Only defined in docs/contracts.md (not part of the OpenAPI). */
export interface InstanceUpdated {
  id: string;
  status: InstanceStatus;
  label?: string;
  phone?: string;
  /** Present while pairing. */
  qr?: string;
  /** Raw gateway health (not the screen label of GET /v1/instances). */
  healthStatus?: "ok" | "throttled" | "followups_paused" | "sending_paused" | "paused" | "blocked";
  /** Number Guard action that caused the update; reload instances and events when present. */
  guardEvent?: { signal: string; action: string; value: number | null; threshold: number | null };
}

/**
 * Events the API pushes to the panel (docs/contracts.md). The server joins the socket to
 * `tenant:<id>` and `user:<id>`; the client never joins rooms. Events are notices only:
 * after a reconnect, reload lists through REST (there is no replay).
 */
export interface ServerToClientEvents {
  "contact.updated": (payload: Contact) => void;
  "opportunity.updated": (payload: Opportunity) => void;
  "qualification.updated": (payload: Qualification) => void;
  "conversation.updated": (payload: Conversation) => void;
  "message.created": (payload: Message) => void;
  "message.updated": (payload: Message) => void;
  "handoff.created": (payload: Handoff) => void;
  "handoff.accepted": (payload: Handoff) => void;
  "instance.updated": (payload: InstanceUpdated) => void;
  "session.expired": (payload: Record<string, never>) => void;
}

/** The panel does not emit events to the API. */
export type ClientToServerEvents = Record<string, never>;

export type RealtimeEventName = Exclude<keyof ServerToClientEvents, "session.expired">;

export type RealtimeStatus = "disabled" | "connecting" | "connected" | "disconnected";

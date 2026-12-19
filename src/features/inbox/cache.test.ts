import type { InfiniteData } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";

import type { Conversation, Message } from "@/lib/api/types";

import { flattenMessages, mergeConversation, mergeDelivery, mergeMessage, sortConversations, upsertMessage } from "./cache";
import type { ConversationListItem, ConversationPage, MessagePage } from "./types";

const conv = (id: string, extra: Partial<ConversationListItem> = {}): ConversationListItem => ({
  id,
  contactId: `c-${id}`,
  instanceId: "i1",
  status: "ai",
  lastInboundAt: "2026-12-18T10:00:00.000Z",
  lastOutboundAt: null,
  summary: null,
  aiTurnCount: 0,
  createdAt: "2026-12-18T09:00:00.000Z",
  updatedAt: "2026-12-18T09:00:00.000Z",
  contact: { id: `c-${id}`, name: id, phoneE164: "+5511999999999", optedOut: false },
  lastMessage: null,
  source: null,
  waitingHuman: false,
  ...extra,
});

const msg = (id: string, conversationId: string, createdAt: string): Message => ({
  id,
  conversationId,
  direction: "inbound",
  author: "lead",
  authorUserId: null,
  type: "text",
  text: id,
  mediaUrl: null,
  transcription: null,
  deliveryStatus: "received",
  waMessageId: null,
  createdAt,
});

const list = (...items: ConversationListItem[]): InfiniteData<ConversationPage, number> => ({
  pages: [{ items, total: items.length }],
  pageParams: [0],
});

describe("inbox cache", () => {
  it("appends new messages to the newest page and replaces updated ones", () => {
    const data: InfiniteData<MessagePage, string | undefined> = {
      pages: [{ items: [msg("m2", "a", "2026-12-18T10:02:00Z")] }, { items: [msg("m1", "a", "2026-12-18T10:01:00Z")] }],
      pageParams: [undefined, "x"],
    };
    const added = upsertMessage(data, msg("m3", "a", "2026-12-18T10:03:00Z"));
    expect(flattenMessages(added).map((m) => m.id)).toEqual(["m1", "m2", "m3"]);
    const updated = upsertMessage(added, { ...msg("m1", "a", "2026-12-18T10:01:00Z"), deliveryStatus: "read" });
    expect(flattenMessages(updated)[0]?.deliveryStatus).toBe("read");
    expect(flattenMessages(updated)).toHaveLength(3);
  });

  it("moves a conversation to the top when a message arrives", () => {
    const data = list(conv("a"), conv("b", { lastInboundAt: "2026-12-18T11:00:00.000Z" }));
    expect(sortConversations(data).map((c) => c.id)).toEqual(["b", "a"]);
    const { data: next, found } = mergeMessage(data, msg("m", "a", "2026-12-18T12:00:00Z"));
    expect(found).toBe(true);
    expect(sortConversations(next).map((c) => c.id)).toEqual(["a", "b"]);
    expect(sortConversations(next)[0]?.lastMessage?.text).toBe("m");
    expect(mergeMessage(data, msg("x", "zzz", "2026-12-18T12:00:00Z")).found).toBe(false);
  });

  it("merges conversation updates keeping contact and drops items that leave the filter", () => {
    const data = list(conv("a"));
    const { contact: _c, lastMessage: _l, ...base } = conv("a");
    void _c;
    void _l;
    const human: Conversation = { ...base, status: "human" };
    const all = mergeConversation(data, human, "all");
    expect(all.data?.pages[0]?.items[0]).toMatchObject({ status: "human", contact: { name: "a" } });
    expect(mergeConversation(data, human, "ai").data?.pages[0]?.items).toHaveLength(0);
    expect(mergeConversation(list(), { ...human, status: "ai" }, "ai").missing).toBe(true);
  });
});

describe("delivery status", () => {
  it("never goes back: a late queued answer keeps failed (and failed is final)", () => {
    const base = msg("m1", "a", "2026-12-18T10:00:00.000Z");
    const failed = { ...base, direction: "outbound" as const, deliveryStatus: "failed" as const };
    expect(mergeDelivery(failed, { ...failed, deliveryStatus: "queued" }).deliveryStatus).toBe("failed");
    expect(mergeDelivery({ deliveryStatus: "sent" }, failed).deliveryStatus).toBe("failed");
    expect(mergeDelivery({ deliveryStatus: "queued" }, { ...failed, deliveryStatus: "read" }).deliveryStatus).toBe("read");
    const data: InfiniteData<MessagePage, undefined> = { pages: [{ items: [failed] }], pageParams: [undefined] };
    const next = upsertMessage(data, { ...failed, deliveryStatus: "queued" });
    expect(flattenMessages(next)[0]!.deliveryStatus).toBe("failed");
  });
});


import type { ReportOverview } from "@/lib/api/types";

/** Consistent mock report for the mocked API (dev:mock and tests). */
export function mockReportOverview(from: string, to: string): ReportOverview {
  return {
    period: { from, to },
    conversations: { total: 48, byStatus: { ai: 12, human: 9, closed: 27 } },
    messages: { inbound: 312, outbound: { total: 480, queued: 3, sent: 25, delivered: 410, read: 36, failed: 4, blocked: 2 } },
    contacts: { new: 27, optedOutInPeriod: 2 },
    opportunities: {
      total: 34,
      byStage: { NEW: 8, AI_ENGAGED: 6, QUALIFIED: 9, WITH_HUMAN: 3, PROPOSAL_OR_SCHEDULED: 2, WON: 3, LOST: 2, DISQUALIFIED: 1 },
      qualified: 17,
      won: 3,
      lost: 2,
      disqualified: 1,
    },
    handoffs: { total: 11, accepted: 8, pending: 3 },
    ai: { runs: 96, errors: 2, costUsd: 1.4823, tokensIn: 182340, tokensOut: 20410 },
  };
}

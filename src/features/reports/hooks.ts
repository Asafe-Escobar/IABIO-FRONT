"use client";

import { keepPreviousData, useQuery } from "@tanstack/react-query";

import { api, unwrap } from "@/lib/api";

import type { Period } from "./format";

export const reportsKeys = {
  overview: (period: Period) => ["reports", "overview", period.from, period.to] as const,
};

/** GET /v1/reports/overview for the period (managers and admins). */
export function useReportOverview(period: Period | null) {
  return useQuery({
    queryKey: reportsKeys.overview(period ?? { from: "", to: "" }),
    queryFn: ({ signal }) =>
      unwrap(api.GET("/v1/reports/overview", { params: { query: { from: period!.from, to: period!.to } }, signal })),
    enabled: period !== null,
    placeholderData: keepPreviousData,
  });
}

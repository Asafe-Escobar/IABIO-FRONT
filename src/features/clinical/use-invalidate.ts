"use client";

import { useQueryClient } from "@tanstack/react-query";

import { CLINICAL_KEY } from "./query-keys";

/** Any clinical mutation refreshes every query under the "clinical" key. */
export function useInvalidate() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: CLINICAL_KEY });
}

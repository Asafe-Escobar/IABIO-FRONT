"use client";

import { useQueryClient } from "@tanstack/react-query";

/** Any clinical mutation refreshes every query under the "clinical" key. */
export function useInvalidate() {
  const qc = useQueryClient();
  return () => void qc.invalidateQueries({ queryKey: ["clinical"] });
}

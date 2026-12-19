"use client";

import { keepPreviousData, useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import { api, unwrap } from "@/lib/api";
import type { components } from "@/lib/api/schema";

export type FormDefinition = components["schemas"]["FormDefinition"];
export type FormSection = FormDefinition["sections"][number];
export type FormField = components["schemas"]["FormField"];
export type Segment = FormDefinition["segment"];
export type Answers = Record<string, Record<string, unknown>>;

export const onboardingKeys = {
  all: ["onboarding"] as const,
  state: () => [...onboardingKeys.all, "state"] as const,
  form: (segment: string | undefined) => [...onboardingKeys.all, "form", segment ?? "default"] as const,
  submissions: () => [...onboardingKeys.all, "submissions"] as const,
};

export function useOnboardingState() {
  return useQuery({
    queryKey: onboardingKeys.state(),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/onboarding", { signal })),
  });
}

/** The definition depends on the segment chosen in the form (common sections + segment block). */
export function useFormDefinition(segment: Segment | undefined) {
  return useQuery({
    queryKey: onboardingKeys.form(segment),
    queryFn: ({ signal }) =>
      unwrap(api.GET("/v1/onboarding/form", { params: { query: segment ? { segment } : {} }, signal })),
    placeholderData: keepPreviousData,
    staleTime: Infinity,
  });
}

export function useSubmissions() {
  return useQuery({
    queryKey: onboardingKeys.submissions(),
    queryFn: ({ signal }) => unwrap(api.GET("/v1/onboarding/submissions", { signal })),
  });
}

export function useSaveDraft() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (answers: Answers) => unwrap(api.PUT("/v1/onboarding/draft", { body: { answers } })),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: onboardingKeys.state() }),
  });
}

export function useSubmitOnboarding() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (answers: Answers) => unwrap(api.POST("/v1/onboarding/submit", { body: { answers } })),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: onboardingKeys.all });
      void queryClient.invalidateQueries({ queryKey: ["settings"] });
      void queryClient.invalidateQueries({ queryKey: ["brain"] });
    },
  });
}

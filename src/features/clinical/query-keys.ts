export const CLINICAL_KEY = ["clinical"] as const;

export type ClinicalTab =
  | "overview"
  | "notes"
  | "evolution"
  | "exams"
  | "vital"
  | "profile"
  | "assessments"
  | "documents"
  | "body"
  | "prescriptions"
  | "alerts"
  | "reports"
  | "ai";

export const clinicalKeys = {
  patients: [...CLINICAL_KEY, "patients"] as const,
  team: [...CLINICAL_KEY, "team"] as const,
  alerts: [...CLINICAL_KEY, "alerts"] as const,
  notes: (pid: string) => [...CLINICAL_KEY, "notes", pid] as const,
  measurements: (pid: string) => [...CLINICAL_KEY, "measurements", pid] as const,
  exams: (pid: string) => [...CLINICAL_KEY, "exams", pid] as const,
  examAlerts: (pid: string) => [...CLINICAL_KEY, "exam-alerts", pid] as const,
  prescriptions: (pid: string) => [...CLINICAL_KEY, "prescriptions", pid] as const,
  reports: (pid: string) => [...CLINICAL_KEY, "reports", pid] as const,
  evolution: (pid: string) => [...CLINICAL_KEY, "evolution", pid] as const,
  timeline: (pid: string) => [...CLINICAL_KEY, "timeline", pid] as const,
  ai: (pid: string) => [...CLINICAL_KEY, "ai", pid] as const,
  vitalSigns: (pid: string) => [...CLINICAL_KEY, "vital-signs", pid] as const,
  clinicalProfile: (pid: string) => [...CLINICAL_KEY, "clinical-profile", pid] as const,
  assessments: (pid: string, specialty = "all") => [...CLINICAL_KEY, "specialty-assessments", pid, specialty] as const,
  documents: (pid: string) => [...CLINICAL_KEY, "documents", pid] as const,
  preConsult: (pid: string) => [...CLINICAL_KEY, "pre-consult-summary", pid] as const,
};

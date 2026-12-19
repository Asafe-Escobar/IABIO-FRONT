"use client";

import { MegaphoneIcon } from "lucide-react";

import { SOURCE_DETAIL, SOURCE_LABELS } from "@/lib/domain/opportunity";

import { useOpportunityDetail } from "./hooks";

/** "Veio do anúncio …" line at the top of the thread (docs/design). */
export function OriginBanner({ opportunityId }: { opportunityId: string | undefined }) {
  const attribution = useOpportunityDetail(opportunityId).data?.attribution;
  if (!attribution || attribution.source === "organic" || attribution.source === "unknown") return null;
  const campaign = attribution.utmCampaign ?? attribution.campaignId;
  return (
    <div className="border-b bg-background px-3 pt-3 sm:px-6">
      <p className="flex items-start gap-2 rounded-xl border bg-card px-3.5 py-2.5 text-[13px] text-muted-foreground">
        <MegaphoneIcon className="mt-0.5 size-3.5 shrink-0 text-primary" aria-hidden />
        <span>
          {attribution.headline ? (
            <>
              Veio do anúncio <strong className="text-foreground">&ldquo;{attribution.headline}&rdquo;</strong> ·{" "}
            </>
          ) : (
            "Veio de anúncio · "
          )}
          {SOURCE_LABELS[attribution.source]}
          {campaign ? ` · campanha ${campaign}` : ""}
          {SOURCE_DETAIL[attribution.source] ? ` · ${SOURCE_DETAIL[attribution.source]}` : ""}
        </span>
      </p>
    </div>
  );
}

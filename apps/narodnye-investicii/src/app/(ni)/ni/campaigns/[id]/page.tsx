"use client";

import { useParams, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { CampaignManage } from "@/components/campaign/CampaignManage";

function CampaignDetail() {
  const params = useParams<{ id: string }>();
  const from = useSearchParams().get("from");
  // Открыт с «Сегодня» Метронома — «Назад» ведёт туда же; из «Целей» — к списку сборов.
  return <CampaignManage id={params.id} backHref={from === "metronom" ? "/safe-to-spend" : "/ni/campaigns"} />;
}

export default function CampaignDetailPage() {
  return (
    <Suspense fallback={null}>
      <CampaignDetail />
    </Suspense>
  );
}

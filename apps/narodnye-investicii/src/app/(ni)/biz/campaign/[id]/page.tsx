"use client";

import { useParams } from "next/navigation";
import { CampaignManage } from "@/components/campaign/CampaignManage";
import { BizShell } from "../../_components/BizShell";

export default function BizCampaignPage() {
  const params = useParams<{ id: string }>();
  return (
    <BizShell tab="goals">
      <CampaignManage id={params.id} backHref="/biz/goals" />
    </BizShell>
  );
}

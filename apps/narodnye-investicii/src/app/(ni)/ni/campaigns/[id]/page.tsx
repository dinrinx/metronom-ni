"use client";

import { useParams } from "next/navigation";
import { CampaignManage } from "@/components/campaign/CampaignManage";

export default function CampaignDetailPage() {
  const params = useParams<{ id: string }>();
  return <CampaignManage id={params.id} backHref="/ni/campaigns" />;
}

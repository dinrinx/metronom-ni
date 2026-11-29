"use client";

import Link from "next/link";
import { Card } from "@/components/ui/Card";
import { campaignProgress } from "@/lib/campaignView";
import { formatRub } from "@/lib/format";
import { sellerFor } from "@/lib/seller";
import { useBiz } from "@/state/useBiz";
import { BackerShell } from "./_components/BackerShell";

/** Путь бэкера, шаг 1: сбор рядом с домом. Показываются только сборы, принимающие взносы. */
export default function BackerStorefrontPage() {
  const { collect } = useBiz();
  const open = Object.values(collect.campaigns).filter((campaign) => campaign.state === "active");
  return (
    <BackerShell tab="storefront">
      <div className="flex flex-col gap-3 px-6 py-6">
        <h1 className="text-h1 text-ink">Предзаказы рядом</h1>
        {open.length === 0 && <p className="text-body text-text-secondary">Сейчас открытых предзаказов нет.</p>}
        {open.map((campaign) => {
          const { percent } = campaignProgress(campaign);
          return (
            <Link key={campaign.id} href={`/backer/c/${campaign.id}`}>
              <Card>
                <p className="text-caption text-text-secondary">{sellerFor(campaign.tenantId).name}</p>
                <p className="mt-1 text-card-title text-ink">{campaign.title}</p>
                <p className="mt-1 text-caption text-text-secondary">
                  {campaign.reward.title} за {formatRub(campaign.reward.unitPrice)} · собрано {percent}%
                </p>
              </Card>
            </Link>
          );
        })}
      </div>
    </BackerShell>
  );
}

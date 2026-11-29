"use client";

import Link from "next/link";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ActiveCampaignCard } from "@/components/campaign/ActiveCampaignCard";
import { formatRub } from "@/lib/format";
import { buildPromiseHistory, campaignLevel } from "@m/domain/collect/promises";
import { useBiz } from "@/state/useBiz";
import { BizShell } from "../_components/BizShell";

export default function GoalsPage() {
  const { campaigns, collect } = useBiz();
  const [disputed, setDisputed] = useState(false);
  const history = buildPromiseHistory(campaigns, Object.values(collect.vouchers), collect.reviews);
  const level = campaignLevel(history);

  return (
    <BizShell tab="goals">
      <div className="flex flex-col gap-4 px-6 py-6">
        <h1 className="text-h1 text-ink">Цели</h1>
        <Link href="/biz/purchase">
          <Button fullWidth>Хочу купить</Button>
        </Link>

        <p className="mt-2 text-caption font-semibold uppercase text-text-secondary">Черновики и сборы</p>
        {campaigns.length === 0 && <p className="text-body text-text-secondary">Сборы появятся после «Хочу купить» → «Предзаказ».</p>}
        {campaigns.map((campaign) => (
          <ActiveCampaignCard key={campaign.id} campaign={campaign} href={`/biz/campaign/${campaign.id}`} />
        ))}

        <p className="mt-2 text-caption font-semibold uppercase text-text-secondary">История обещаний</p>
        <Card>
          <p className="text-body text-ink" data-testid="promise-history">
            Завершённых сборов: {history.completedCampaigns} · наград выдано в срок: {history.vouchersRedeemedOnTime} из {history.vouchersTotal} ·
            отзывов: {history.reviews.length}
          </p>
          <p className="mt-3 text-caption font-semibold text-ink">
            Уровень «{level.title}» — лимит сбора {formatRub(level.limit)}
          </p>
          <p className="mt-1 text-caption text-text-secondary">Почему такой лимит: {level.why}</p>
          <div className="mt-3">
            <Button variant="secondary" fullWidth onClick={() => setDisputed(true)} disabled={disputed}>
              {disputed ? "Заявка на пересмотр отправлена (демо)" : "Оспорить"}
            </Button>
          </div>
        </Card>
      </div>
    </BizShell>
  );
}

"use client";

import Link from "next/link";
import { useParams, useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { BackerCampaignCard } from "@/components/campaign/BackerCampaignCard";
import { tenantCampaigns, toBackerCampaignView } from "@m/domain/access/access";
import { formatRub } from "@/lib/format";
import { sellerFor } from "@/lib/seller";
import { buildPromiseHistory } from "@m/domain/collect/promises";
import { DEMO_BACKER_ID } from "@/state/appStore";
import { useBiz } from "@/state/useBiz";
import { BackerShell } from "../../_components/BackerShell";

/** Путь бэкера, шаги 2–3: карточка → «Поддержать» (сумма → подтверждение оплаты, не больше двух экранов). */
export default function BackerCampaignPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { collect, store } = useBiz();
  const [stage, setStage] = useState<"card" | "amount" | "confirm">("card");
  const [quantity, setQuantity] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const campaign = collect.campaigns[params.id];

  if (!campaign) {
    return (
      <BackerShell>
        <p className="px-6 py-10 text-body text-text-secondary">Сбор не найден.</p>
      </BackerShell>
    );
  }

  const history = buildPromiseHistory(tenantCampaigns(collect, campaign.tenantId), Object.values(collect.vouchers), collect.reviews);
  const amount = quantity * campaign.reward.unitPrice;

  function pay() {
    const result = store.collectCommand(campaign!.id, {
      type: "contribute",
      contributionId: `${campaign!.id}:me:${Date.now()}`,
      backerId: DEMO_BACKER_ID,
      amount,
    });
    if (result) return setError(result);
    router.push("/backer/rewards");
  }

  return (
    <BackerShell tab="storefront">
      <div className="flex flex-col px-6 py-6">
        {stage === "card" && (
          <>
            <Link href="/backer" className="mb-4 text-2xl leading-none text-ink" aria-label="Назад">‹</Link>
            <BackerCampaignCard campaign={toBackerCampaignView(campaign)} seller={sellerFor(campaign.tenantId)} history={history} />
            <div className="mt-6">
              {campaign.state === "active" ? (
                <Button fullWidth onClick={() => setStage("amount")}>Поддержать</Button>
              ) : (
                <p className="text-body text-text-secondary">Сбор сейчас не принимает взносы.</p>
              )}
            </div>
          </>
        )}

        {stage === "amount" && (
          <>
            <button onClick={() => setStage("card")} className="self-start text-2xl leading-none text-ink" aria-label="Назад">‹</button>
            <h1 className="mt-4 text-h1 text-ink">Сколько наград?</h1>
            <p className="mt-2 text-body text-text-secondary">{campaign.reward.title} — {formatRub(campaign.reward.unitPrice)} за штуку</p>
            <div className="mt-6 flex items-center justify-center gap-6">
              <Button variant="secondary" onClick={() => setQuantity((q) => Math.max(1, q - 1))} aria-label="Меньше">−</Button>
              <span className="text-h1 text-ink" data-testid="backer-quantity">{quantity}</span>
              <Button variant="secondary" onClick={() => setQuantity((q) => Math.min(10, q + 1))} aria-label="Больше">+</Button>
            </div>
            <p className="mt-4 text-center text-card-title text-ink">{formatRub(amount)}</p>
            <div className="mt-8">
              <Button fullWidth onClick={() => setStage("confirm")}>Дальше</Button>
            </div>
          </>
        )}

        {stage === "confirm" && (
          <>
            <button onClick={() => setStage("amount")} className="self-start text-2xl leading-none text-ink" aria-label="Назад">‹</button>
            <h1 className="mt-4 text-h1 text-ink">Подтвердите оплату</h1>
            <Card className="mt-4">
              <p className="text-body text-ink">{campaign.title}</p>
              <p className="mt-1 text-caption text-text-secondary">
                {quantity} × {campaign.reward.title} · {formatRub(amount)} · с карты ВТБ (демо)
              </p>
              <p className="mt-2 text-caption text-text-secondary">Именной ваучер появится в «Мои награды». Деньги идут поставщику по смете.</p>
            </Card>
            {error && <p className="mt-4 text-caption text-danger">{error}</p>}
            <div className="mt-8">
              <Button fullWidth onClick={pay}>Оплатить {formatRub(amount)}</Button>
            </div>
          </>
        )}
      </div>
    </BackerShell>
  );
}

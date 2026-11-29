import Link from "next/link";
import { Card } from "@/components/ui/Card";
import type { Campaign } from "@m/domain/collect/types";
import { CampaignCard } from "./CampaignCard";

/** Вкладка «Цели» Метронома (SPEC 2.8): «Проверить трату» + мои сборы. */
export function CampaignListScreen({ campaigns }: { campaigns: Campaign[] }) {
  return (
    <div className="flex flex-col px-6 py-6">
      <div className="flex items-center justify-between">
        <h1 className="text-h1 text-ink">Цели</h1>
      </div>

      <Link href="/biz/purchase" className="mt-4 block" data-testid="goals-purchase-entry">
        <Card>
          <p className="text-card-title text-ink">Проверить трату</p>
          <p className="mt-1 text-caption text-text-secondary">Хватит ли денег на покупку и какие есть варианты</p>
        </Card>
      </Link>

      <p className="mt-6 text-caption font-semibold uppercase text-text-secondary">Мои сборы</p>
      <div className="mt-4 flex flex-col gap-3">
        {campaigns.length === 0 && <p className="text-body text-text-secondary">Сборов пока нет</p>}
        {campaigns.map((c) => (
          <Link key={c.id} href={`/ni/campaigns/${c.id}`}>
            <CampaignCard campaign={c} />
          </Link>
        ))}
      </div>
    </div>
  );
}

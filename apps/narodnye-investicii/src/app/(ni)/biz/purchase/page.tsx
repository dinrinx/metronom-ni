"use client";

import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { TODAY } from "@/lib/bizSnapshot";
import { formatDate, formatRub } from "@/lib/format";
import { checkPurchase, type PurchaseCheck } from "@m/domain/planning/purchase-check";
import { buildPlanForecast } from "@m/domain/planning/plan-mode";
import { useBiz } from "@/state/useBiz";
import { BackLink, BizShell } from "../_components/BizShell";

const num = (value: string) => Number(value.replace(/\s/g, "")) || 0;

/** «Проверка крупной траты» (SPEC 2.2) — единственная точка входа в сбор. */
function PurchaseInner() {
  const params = useSearchParams();
  const { biz, snapshot } = useBiz();
  const [amount, setAmount] = useState(params.get("amount") ?? "");
  const [supplier, setSupplier] = useState(params.get("supplier") ?? "");
  const [item, setItem] = useState(params.get("item") ?? "");
  const [result, setResult] = useState<PurchaseCheck | null>(null);

  function check() {
    const planMode = biz.mode === "plan" && biz.plan;
    const forecast = planMode ? buildPlanForecast({ ...biz.plan!, oneOffPurchases: 0 }, TODAY) : null;
    setResult(
      checkPurchase({
        amount: num(amount),
        supplierName: supplier.trim(),
        plan: forecast ? forecast.plan : snapshot.plan,
        reserveFloor: planMode ? biz.plan!.desiredReserve : snapshot.reserveFloor,
        today: TODAY,
      }),
    );
  }

  return (
    <BizShell>
      <div className="flex flex-col px-6 py-6">
        <BackLink href="/safe-to-spend" label="Назад в Метроном" />
        <h1 className="mt-4 text-h1 text-ink">Хочу купить</h1>
        <p className="mt-2 text-body text-text-secondary">Метроном проверит, не опустит ли покупка деньги ниже резерва в ближайшие 30 дней.</p>
        <div className="mt-6 flex flex-col gap-3">
          <Input inputMode="numeric" placeholder="Сумма покупки" suffix="₽" value={amount} onChange={(e) => { setAmount(e.target.value); setResult(null); }} />
          <Input placeholder="Что покупаю" value={item} onChange={(e) => { setItem(e.target.value); setResult(null); }} />
          <Input placeholder="Поставщик" value={supplier} onChange={(e) => { setSupplier(e.target.value); setResult(null); }} />
          <Button fullWidth disabled={num(amount) <= 0 || supplier.trim() === ""} onClick={check}>
            Проверить трату
          </Button>
        </div>

        {result && (
          <div className="mt-6 flex flex-col gap-3" data-testid="purchase-result">
            <Card>
              <p className="text-card-title text-ink">
                {result.fits ? "Можно покупать" : `Не хватает ${formatRub(result.shortfall)} до резерва`}
              </p>
              <p className="mt-1 text-caption text-text-secondary">
                Минимум за 30 дней после покупки: {formatRub(result.minBalanceAfter)} при резерве {formatRub(result.reserveFloor)}.
              </p>
            </Card>
            {result.fits ? (
              <p className="text-body text-text-secondary">Покупка не задевает резерв — сбор не нужен.</p>
            ) : (
              <>
                <p className="text-caption font-semibold uppercase text-text-secondary">Варианты</p>
                {result.options.map((option, index) => (
                  <Card key={option.id}>
                    <p className="text-body font-semibold text-ink">
                      {index + 1}. {option.title}
                    </p>
                    <p className="mt-1 text-caption text-text-secondary">{option.summary}</p>
                    <p className="mt-1 text-caption text-text-secondary">
                      Риск {option.risk} · стоимость {formatRub(option.cost)} · долг {formatRub(option.debtLoad)}
                      {option.availableDate ? ` · хватит к ${formatDate(option.availableDate)}` : ""}
                    </p>
                    {option.id === "preorder" && (
                      <Link
                        className="mt-3 block"
                        href={`/biz/campaign/new?amount=${result.amount}&supplier=${encodeURIComponent(result.supplierName)}&item=${encodeURIComponent(item.trim())}`}
                      >
                        <Button fullWidth>Предзаказ у своих клиентов</Button>
                      </Link>
                    )}
                  </Card>
                ))}
                <p className="text-caption text-text-secondary">{result.orderExplanation}</p>
              </>
            )}
          </div>
        )}
      </div>
    </BizShell>
  );
}

export default function PurchasePage() {
  return (
    <Suspense fallback={null}>
      <PurchaseInner />
    </Suspense>
  );
}

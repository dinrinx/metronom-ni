"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { BackerCampaignCard } from "@/components/campaign/BackerCampaignCard";
import { toBackerCampaignView } from "@m/domain/access/access";
import { TODAY } from "@/lib/bizSnapshot";
import { formatRub } from "@/lib/format";
import { sellerFor } from "@/lib/seller";
import { checkSupplierByInn } from "@m/domain/collect/campaign";
import { buildPromiseHistory, campaignLevel } from "@m/domain/collect/promises";
import { taxRate } from "@m/domain/collect/envelopes";
import { useBiz } from "@/state/useBiz";
import { BackLink, BizShell } from "../../_components/BizShell";

const num = (value: string) => Number(String(value).replace(/\s/g, "")) || 0;

// Агент подсказывает себестоимость награды по отрасли (доля от цены товара).
const COST_SHARE: Record<string, { share: number; reward: string }> = {
  horeca: { share: 35, reward: "Абонемент на 10 кофе" },
  beauty: { share: 30, reward: "Процедура со скидкой" },
  retail: { share: 45, reward: "Товар из первой партии" },
};

function addDays(iso: string, days: number) {
  const date = new Date(`${iso}T00:00:00.000Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/** Мастер предзаказа (SPEC 2.8 шаг 5): поставщик и смета → награды → предпросмотр → «На модерацию». */
function WizardInner() {
  const { mounted, tenantId } = useBiz();
  // Подсказки агента зависят от отрасли бизнеса — форма создаётся после загрузки стора.
  if (!mounted) return null;
  return <WizardForm key={tenantId} tenantId={tenantId} />;
}

function WizardForm({ tenantId }: { tenantId: string }) {
  const params = useSearchParams();
  const router = useRouter();
  // tenantId приходит снаружи: собственный useBiz() этого компонента в первом рендере ещё видит сид.
  const { store, campaigns, collect } = useBiz();
  const hint = COST_SHARE[tenantId] ?? COST_SHARE.horeca!;
  const [step, setStep] = useState(1);
  const [error, setError] = useState<string | null>(null);
  const supplierFromCheck = params.get("supplier") ?? "";
  const [form, setForm] = useState({
    // Название сбора = название покупки из «Проверки траты».
    title: params.get("item") || (supplierFromCheck ? `Закупка: ${supplierFromCheck}` : "Закупка оборудования"),
    amount: params.get("amount") ?? "",
    supplierName: supplierFromCheck,
    supplierInn: "7700000099",
    supplierAccount: "40702810000000000099",
    rewardTitle: hint.reward,
    nominal: "5000",
    discount: "20",
    costShare: String(hint.share),
    rewardDeadline: addDays(TODAY, 60),
  });
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) => setForm((f) => ({ ...f, [key]: event.target.value }));

  const goal = num(form.amount);
  const level = campaignLevel(buildPromiseHistory(campaigns, Object.values(collect.vouchers), collect.reviews));
  const overLimit = goal > level.limit;
  const unitPrice = Math.round(num(form.nominal) * (1 - num(form.discount) / 100));
  const unitCost = Math.round(num(form.nominal) * (num(form.costShare) / 100));
  const backersNeeded = unitPrice > 0 ? Math.ceil(goal / unitPrice) : 0;
  const rewardsReserve = backersNeeded * unitCost;
  const taxReserve = Math.round(goal * taxRate(store.taxSettings));
  const discountLoss = backersNeeded * (num(form.nominal) - unitPrice);

  const draft = {
    title: form.title.trim(),
    goalAmount: goal,
    deadline: addDays(TODAY, 30),
    supplier: {
      id: "draft",
      name: form.supplierName.trim(),
      inn: form.supplierInn.trim(),
      verified: checkSupplierByInn(form.supplierInn.trim()),
      zsk: "green" as const,
      requisites: { accountNumber: form.supplierAccount.trim(), bik: "044525000" },
    },
    reward: { kind: "goods" as const, title: form.rewardTitle.trim(), unitPrice, unitCost, deadline: form.rewardDeadline },
    stages: [{ id: "draft:stage:1", title: "Оплата поставщику", amount: goal, paid: false }],
    contributions: [],
  };

  const step1Ok = draft.title && goal > 0 && !overLimit && draft.supplier.name && draft.supplier.inn && draft.supplier.requisites.accountNumber;
  const step2Ok = draft.reward.title && unitPrice > 0 && unitCost > 0 && form.rewardDeadline;

  function submit() {
    const id = `${tenantId}-${crypto.randomUUID().slice(0, 8)}`;
    const createError = store.collectCreate({
      ...draft,
      id,
      tenantId,
      authorId: `author_${tenantId}`,
      authorAccountId: `author_account_${tenantId}`,
      authorZsk: "green",
      supplier: { ...draft.supplier, id: `sup_${id}` },
      stages: [{ id: `${id}:stage:1`, title: "Оплата поставщику", amount: goal, paid: false }],
    });
    if (createError) return setError(createError);
    store.collectCommand(id, { type: "submit" });
    router.push(`/ni/campaigns/${id}?from=metronom`);
  }

  return (
    <BizShell>
      <div className="flex flex-col px-6 py-6">
        {step === 1 ? <BackLink href="/biz/purchase" /> : (
          <button onClick={() => setStep(step - 1)} className="self-start text-2xl leading-none text-ink" aria-label="Назад">‹</button>
        )}
        <p className="mt-4 text-caption text-text-secondary">Предзаказ · шаг {step} из 3</p>

        {step === 1 && (
          <>
            <h1 className="mt-1 text-h1 text-ink">Поставщик и смета</h1>
            <div className="mt-6 flex flex-col gap-3">
              <Input placeholder="Название сбора" value={form.title} onChange={set("title")} />
              <Input inputMode="numeric" placeholder="Сумма сметы" suffix="₽" value={form.amount} onChange={set("amount")} aria-label="Сумма сметы" />
              <Input placeholder="Поставщик" value={form.supplierName} onChange={set("supplierName")} aria-label="Поставщик" />
              <Input inputMode="numeric" placeholder="ИНН поставщика" value={form.supplierInn} onChange={set("supplierInn")} />
              <Input inputMode="numeric" placeholder="Счёт поставщика" value={form.supplierAccount} onChange={set("supplierAccount")} />
              <p className="text-caption text-text-secondary">ИНН и счёт — синтетические демо-значения. Деньги сбора уйдут только на этот счёт поставщика.</p>
              <Card>
                <p className={`text-caption font-semibold ${overLimit ? "text-danger" : "text-ink"}`}>
                  Лимит сбора: {formatRub(level.limit)} (уровень «{level.title}»)
                </p>
                <p className="mt-1 text-caption text-text-secondary">Почему такой лимит: {level.why}</p>
              </Card>
            </div>
            <div className="mt-8">
              <Button fullWidth disabled={!step1Ok} onClick={() => setStep(2)}>Дальше: награды</Button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <h1 className="mt-1 text-h1 text-ink">Награды бэкерам</h1>
            <div className="mt-6 flex flex-col gap-3">
              <Input placeholder="Что получит бэкер (товар)" value={form.rewardTitle} onChange={set("rewardTitle")} />
              <label className="text-caption text-text-secondary">Цена товара без скидки<Input inputMode="numeric" suffix="₽" value={form.nominal} onChange={set("nominal")} /></label>
              <label className="text-caption text-text-secondary">Скидка бэкеру<Input inputMode="numeric" suffix="%" value={form.discount} onChange={set("discount")} /></label>
              <label className="text-caption text-text-secondary">
                Себестоимость, % от цены (агент оценил {hint.share}% для вашей отрасли)
                <Input inputMode="numeric" suffix="%" value={form.costShare} onChange={set("costShare")} />
              </label>
              <label className="text-caption text-text-secondary">Выдать награды до<Input type="date" value={form.rewardDeadline} onChange={set("rewardDeadline")} /></label>
            </div>
            <Card className="mt-4">
              <p className="text-body font-semibold text-ink" data-testid="wizard-impact">
                Бэкер платит {formatRub(unitPrice)}, себестоимость {formatRub(unitCost)}. Нужно {backersNeeded} бэкеров.
              </p>
              <p className="mt-2 text-caption text-text-secondary">
                Как это повлияет на деньги: когда сбор наберётся, Метроном зарезервирует из ваших денег {formatRub(rewardsReserve)} в конверт
                «Награды бэкерам» и {formatRub(taxReserve)} в «Налог со сбора». Safe-to-Spend снизится на {formatRub(rewardsReserve + taxReserve)} до
                выдачи наград. Скидка — это {formatRub(discountLoss)} выручки, которую вы не получите.
              </p>
            </Card>
            <div className="mt-8">
              <Button fullWidth disabled={!step2Ok} onClick={() => setStep(3)}>Дальше: предпросмотр</Button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <p className="mt-1 text-caption font-semibold uppercase text-text-secondary">Так бэкер увидит сбор в ВТБ Онлайн</p>
            <div className="mt-3 rounded-lg border border-border-default p-4">
              <BackerCampaignCard campaign={toBackerCampaignView(draft)} seller={sellerFor(tenantId)} />
            </div>
            {error && <p className="mt-4 text-caption text-danger">{error}</p>}
            <div className="mt-8">
              <Button fullWidth onClick={submit}>На модерацию</Button>
            </div>
          </>
        )}
      </div>
    </BizShell>
  );
}

export default function CampaignWizardPage() {
  return (
    <Suspense fallback={null}>
      <WizardInner />
    </Suspense>
  );
}

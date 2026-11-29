"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { checkSupplierByInn } from "@m/domain/collect/campaign";
import { FIRST_CAMPAIGN_LIMIT } from "@m/domain/collect/types";
import { formatRub } from "@/lib/format";
import { useAppState } from "@/state/AppStateContext";

function toAmount(value: string) {
  return Number(value.replace(/\s/g, "")) || 0;
}

export default function NewCampaignPage() {
  const router = useRouter();
  const { activeProfile, campaigns, createCampaign, collectCommand } = useAppState();
  const [form, setForm] = useState({
    title: "",
    amount: "",
    rewardTitle: "",
    rewardPrice: "",
    rewardCost: "",
    rewardDeadline: "",
    supplierName: "",
    supplierInn: "",
    supplierAccount: "",
  });
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof typeof form) => (event: { target: { value: string } }) =>
    setForm((current) => ({ ...current, [key]: event.target.value }));

  // Лимит первого сбора (SPEC 2.7): пока нет ни одного выполненного сбора.
  const isFirst = !campaigns.some((campaign) => campaign.state === "fulfilled");
  const goal = toAmount(form.amount);
  const overLimit = isFirst && goal > FIRST_CAMPAIGN_LIMIT;
  const filled = Object.values(form).every((value) => value.trim().length > 0);
  const canSubmit = filled && goal > 0 && !overLimit;

  function handleSubmit() {
    const id = `${activeProfile.id}-${Date.now()}`;
    const createError = createCampaign({
      id,
      tenantId: activeProfile.id,
      authorId: `author_${activeProfile.id}`,
      authorAccountId: `author_account_${activeProfile.id}`,
      title: form.title.trim(),
      goalAmount: goal,
      deadline: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString().slice(0, 10),
      supplier: {
        id: `sup_${id}`,
        name: form.supplierName.trim(),
        inn: form.supplierInn.trim(),
        // Заглушка проверки поставщика по ИНН; статус ЗСК — заглушка green.
        verified: checkSupplierByInn(form.supplierInn.trim()),
        zsk: "green",
        requisites: { accountNumber: form.supplierAccount.trim(), bik: "044525000" },
      },
      authorZsk: "green",
      reward: {
        kind: "goods",
        title: form.rewardTitle.trim(),
        unitPrice: toAmount(form.rewardPrice),
        unitCost: toAmount(form.rewardCost),
        deadline: form.rewardDeadline,
      },
      stages: [{ id: `${id}:stage:1`, title: "Оплата поставщику", amount: goal, paid: false }],
    });
    if (createError) {
      setError(createError);
      return;
    }
    collectCommand(id, { type: "submit" });
    router.push(`/ni/campaigns/${id}`);
  }

  return (
    <div className="flex justify-center bg-surface">
      <div className="w-full max-w-md bg-white">
        <div className="flex flex-col px-6 py-8">
          <button onClick={() => router.back()} className="self-start text-2xl leading-none text-ink" aria-label="Назад">
            ‹
          </button>
          <h1 className="mt-4 text-h1 text-ink">Новый предзаказ</h1>
          <p className="mt-2 text-body text-text-secondary">
            Клиенты оплачивают товар заранее, деньги идут поставщику по смете, а не на ваш счёт.
          </p>

          <p className="mt-6 text-caption font-semibold uppercase text-text-secondary">Цель</p>
          <div className="mt-2 flex flex-col gap-3">
            <Input placeholder="Название сбора" value={form.title} onChange={set("title")} />
            <Input inputMode="numeric" placeholder="Сумма сметы" suffix="₽" value={form.amount} onChange={set("amount")} />
            {isFirst && (
              <p className={`text-caption ${overLimit ? "text-danger" : "text-text-secondary"}`}>
                Лимит первого сбора — {formatRub(FIRST_CAMPAIGN_LIMIT)}.
              </p>
            )}
          </div>

          <p className="mt-6 text-caption font-semibold uppercase text-text-secondary">Награда бэкеру (товар)</p>
          <div className="mt-2 flex flex-col gap-3">
            <Input placeholder="Что получит бэкер" value={form.rewardTitle} onChange={set("rewardTitle")} />
            <Input inputMode="numeric" placeholder="Стоимость для бэкера" suffix="₽" value={form.rewardPrice} onChange={set("rewardPrice")} />
            <Input inputMode="numeric" placeholder="Себестоимость для вас" suffix="₽" value={form.rewardCost} onChange={set("rewardCost")} />
            <Input type="date" aria-label="Срок выдачи награды" value={form.rewardDeadline} onChange={set("rewardDeadline")} />
          </div>

          <p className="mt-6 text-caption font-semibold uppercase text-text-secondary">Поставщик</p>
          <div className="mt-2 flex flex-col gap-3">
            <Input placeholder="Название поставщика" value={form.supplierName} onChange={set("supplierName")} />
            <Input inputMode="numeric" placeholder="ИНН поставщика" value={form.supplierInn} onChange={set("supplierInn")} />
            <Input inputMode="numeric" placeholder="Счёт поставщика" value={form.supplierAccount} onChange={set("supplierAccount")} />
          </div>

          {error && <p className="mt-4 text-caption text-danger">{error}</p>}

          <div className="mt-8">
            <Button fullWidth disabled={!canSubmit} onClick={handleSubmit}>
              Отправить на модерацию
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}

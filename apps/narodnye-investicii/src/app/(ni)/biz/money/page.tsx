"use client";

import { Card } from "@/components/ui/Card";
import { formatDate, formatRub } from "@/lib/format";
import { REWARDS_ENVELOPE_ID, TAX_ENVELOPE_ID } from "@m/domain/collect/envelopes";
import { useBiz } from "@/state/useBiz";
import { BizShell } from "../_components/BizShell";

export default function MoneyPage() {
  const { snapshot } = useBiz();
  const { state, plan, reserveFloor } = snapshot;
  const max = Math.max(...plan.days.map((day) => Math.abs(day.closingBalance)), 1);
  const envelopes = state.envelopes.filter((envelope) => envelope.id !== "env_free");

  return (
    <BizShell tab="money">
      <div className="flex flex-col gap-4 px-6 py-6">
        <h1 className="text-h1 text-ink">Деньги</h1>

        <p className="text-caption font-semibold uppercase text-text-secondary">Конверты</p>
        <div className="flex flex-col gap-2" data-testid="money-envelopes">
          {envelopes.map((envelope) => {
            const fromCampaign = envelope.id === REWARDS_ENVELOPE_ID || envelope.id === TAX_ENVELOPE_ID;
            return (
              <div key={envelope.id} className="flex items-center justify-between rounded-lg bg-surface p-3">
                <div>
                  <p className="text-body text-ink">{envelope.title}</p>
                  <p className="text-caption text-text-secondary">
                    {envelope.dueLabel}
                    {fromCampaign ? " · из сбора" : ""}
                  </p>
                </div>
                <span className="text-body font-semibold text-ink">{formatRub(envelope.targetAmount)}</span>
              </div>
            );
          })}
        </div>

        <p className="mt-2 text-caption font-semibold uppercase text-text-secondary">Прогноз на 30 дней</p>
        <Card>
          <div className="flex h-24 items-end gap-[2px]" aria-label="Остаток по дням">
            {plan.days.map((day) => (
              <div
                key={day.date}
                title={`${day.date}: ${day.closingBalance} ₽`}
                className="flex-1 rounded-t-sm"
                style={{
                  height: `${Math.max(4, (Math.abs(day.closingBalance) / max) * 100)}%`,
                  background:
                    day.closingBalance < 0
                      ? "var(--color-danger)"
                      : day.closingBalance < reserveFloor
                        ? "var(--color-warning)"
                        : "var(--color-accent)",
                }}
              />
            ))}
          </div>
          <p className="mt-2 text-caption text-text-secondary">
            Минимум за 30 дней: {formatRub(plan.minimumBalance)}
            {plan.firstDeficitDate ? ` · разрыв ${formatDate(plan.firstDeficitDate)}` : " · разрыва нет"}
          </p>
        </Card>

        <details className="rounded-lg bg-surface p-3">
          <summary className="cursor-pointer text-body font-semibold text-ink">Откуда это число?</summary>
          <p className="mt-2 text-caption text-text-secondary">
            Safe-to-Spend = на счетах {formatRub(state.currentAccountsTotal)} − подтверждённые обязательства {formatRub(state.committedTotal)} ={" "}
            {formatRub(state.safeToSpend)}.
          </p>
          <ul className="mt-2 flex flex-col gap-1">
            {state.obligations
              .filter((item) => item.status === "confirmed")
              .map((item) => (
                <li key={item.id} className="text-caption text-text-secondary">
                  {item.title}: {formatRub(item.amount)}
                </li>
              ))}
          </ul>
        </details>
      </div>
    </BizShell>
  );
}

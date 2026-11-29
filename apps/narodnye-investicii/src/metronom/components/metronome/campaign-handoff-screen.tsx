"use client";

import { useEffect, useMemo, useState } from "react";
import { calculateSafeToSpend, calculateTotalCommitted } from "@m/domain/finance/calculate-safe-to-spend";
import { applyCollectLedger, campaignRaised, REWARDS_ENVELOPE_TITLE, TAX_ENVELOPE_TITLE } from "@m/domain/collect/envelopes";
import type { DemoAction } from "@m/domain/events/reducer";
import type { DemoState } from "@m/domain/types";
import { formatMoney, formatRuDate } from "@m/lib/formatting";
import { tenantLedger, useAppStore } from "@/state/appStore";

/**
 * Приёмка сбора в Метрономе. Данные берутся из того же стора, что и у «Народного предзаказа»:
 * ядро показывает, какие конверты создаст по взносам (SPEC 2.5), и после подтверждения учитывает их в Safe-to-Spend.
 */
export function CampaignHandoffScreen({
  state,
  dispatch,
  dispatchRouteAction,
}: {
  state: DemoState;
  dispatch: (action: DemoAction) => void;
  dispatchRouteAction: (action: DemoAction) => void;
}) {
  const pendingHandoff = useAppStore((store) => store.pendingHandoff);
  const collect = useAppStore((store) => store.collect);
  const taxSettings = useAppStore((store) => store.taxSettings);
  const clearPendingHandoff = useAppStore((store) => store.clearPendingHandoff);
  // До монтирования рендер совпадает с серверным (пустой экран).
  const [mounted, setMounted] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- однократный флаг гидрации
  useEffect(() => setMounted(true), []);

  const handoff = mounted ? pendingHandoff : null;
  const campaign = handoff ? collect.campaigns[handoff.campaignId] ?? null : null;
  const profileMismatch = handoff !== null && handoff.profileId !== state.industryProfileId;

  useEffect(() => {
    if (handoff && profileMismatch) {
      dispatch({ type: "change_profile", profileId: handoff.profileId });
    }
  }, [dispatch, handoff, profileMismatch]);

  const ledger = useMemo(
    () => (handoff ? tenantLedger(collect, handoff.profileId, taxSettings) : null),
    [collect, handoff, taxSettings],
  );

  if (!mounted || profileMismatch) {
    return <div className="screen-body" />;
  }

  if (!campaign || !ledger) {
    return (
      <div className="screen-body">
        <h1 className="screen-title compact">Нет сбора для приёмки</h1>
        <p className="screen-copy">Откройте сбор в «Народном предзаказе» и нажмите «Открыть в Метрономе».</p>
        <div className="push-bottom stack gap-sm">
          {/* /ni — другая зона, next/link туда не ведёт */}
          {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
          <a className="cta-button" href="/ni/campaigns">
            К сборам
          </a>
        </div>
      </div>
    );
  }

  const preview = applyCollectLedger(state, ledger);
  const safeToSpend = calculateSafeToSpend(state.currentAccountsTotal, calculateTotalCommitted(preview.obligations));
  const raised = campaignRaised(campaign);

  const confirm = () => {
    dispatchRouteAction({ type: "apply_campaign_handoff", campaignTitle: campaign.title, ledger });
    clearPendingHandoff();
  };

  return (
    <div className="screen-body">
      <h1 className="screen-title compact">
        Сбор «{campaign.title}». Пришло {formatMoney(raised)}
      </h1>
      <p className="screen-copy">
        Деньги сбора уходят поставщику по смете. Метроном резервирует из своих денег то, что вы должны бэкерам и налоговой.
      </p>

      <div className="fact-list-card">
        <div className="stack gap-sm">
          <div className="row-between">
            <strong>{REWARDS_ENVELOPE_TITLE}</strong>
            <span className="muted" data-testid="handoff-rewards">{formatMoney(ledger.rewards.amount)}</span>
          </div>
          <span className="muted">
            {ledger.rewards.openVouchers} невыданных наград
            {ledger.rewards.dueDate ? ` · до ${formatRuDate(ledger.rewards.dueDate)}` : ""}
          </span>
        </div>
        <div className="stack gap-sm">
          <div className="row-between">
            <strong>{TAX_ENVELOPE_TITLE}</strong>
            <span className="muted" data-testid="handoff-tax">{formatMoney(ledger.tax.amount)}</span>
          </div>
          <span className="muted">
            {Math.round(ledger.tax.rate * 1000) / 10}% от {formatMoney(ledger.tax.base)} взносов
          </span>
        </div>
        <div className="row-between strong-top">
          <span className="muted">Safe-to-Spend</span>
          <strong data-testid="handoff-safe-to-spend">{formatMoney(safeToSpend)}</strong>
        </div>
      </div>

      <div className="push-bottom stack gap-sm">
        <button className="cta-button" onClick={confirm} type="button">
          Подтвердить и зарезервировать
        </button>
      </div>
    </div>
  );
}

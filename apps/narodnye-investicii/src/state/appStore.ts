"use client";

// Единственный клиентский стор продукта (SPEC 1 п. 1, 4.5): Метроном, «Народный предзаказ» и модуль «Сбор»
// живут в одном модуле и под одним ключом хранения. Передачи данных между зонами через отдельные ключи нет.
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { DemoState, IndustryProfileId } from "@m/domain/types";
import { demoReducer, recalculateState, type DemoAction } from "@m/domain/events/reducer";
import { createInitialState, DEMO_NOW } from "@m/lib/demo/fixtures";
import {
  addReview,
  applyCampaignCommand,
  createCampaign,
  updateVoucher,
  type NewCampaign,
  type CampaignCommand,
  type CollectState,
} from "@m/domain/collect/campaign";
import { applyCollectLedger, buildCollectLedger, type TaxSettings } from "@m/domain/collect/envelopes";
import { COLLECT_SEED } from "@m/lib/demo/collect-seed";
import { redeemVoucher, showVoucherQr, type QrPayload } from "@m/domain/collect/voucher";
import type { PlanInputs } from "@m/domain/planning/plan-mode";
import { initialAppState } from "@/lib/mockData";
import { niReducer, type Action as NiAction } from "@/state/niReducer";
import type { AppState } from "@/types";

export const APP_STORAGE_KEY = "metronom-app";
const STORE_VERSION = 2;
/** Ключи до объединения сторов — удаляются при первом запуске. */
const LEGACY_KEYS = ["metronome-demo-state", "kontur-doveria-state", "handoff:campaign-closed"];

export type PendingHandoff = { campaignId: string; profileId: IndustryProfileId };

/** Режим Метронома (SPEC 2.1): «Ритм» — бизнес работает, «План» — только запускается. */
export type BizState = { mode: "rhythm" | "plan" | null; plan: PlanInputs | null };

/** Демо-бэкер в ВТБ Онлайн (синтетический). */
export const DEMO_BACKER_ID = "backer_me";

type AppData = DemoState & {
  ni: AppState;
  collect: CollectState;
  taxSettings: TaxSettings;
  /** Сбор, который автор открыл в Метрономе (раньше передавался через отдельный ключ localStorage). */
  pendingHandoff: PendingHandoff | null;
  biz: BizState;
};

export type AppStore = AppData & {
  dispatch: (action: DemoAction) => void;
  resetDemoForProfile: (profileId: IndustryProfileId) => void;
  /** Переключатель демо-сценариев: весь стор — к сиду, бизнес в режиме «Ритм». */
  resetDemoScenario: (profileId: IndustryProfileId) => void;
  niDispatch: (action: NiAction) => void;
  /** Команда автомату сбора; при взносах ядро пересчитывает конверты «Награды бэкерам» и «Налог со сбора». */
  collectCommand: (campaignId: string, command: CampaignCommand, meta?: { commandId: string; at: string }) => string | null;
  /** Черновик сбора (draft) через автомат. */
  collectCreate: (campaign: NewCampaign) => string | null;
  setPendingHandoff: (event: PendingHandoff) => void;
  setBiz: (patch: Partial<BizState>) => void;
  /** Бэкер открывает QR: каждый показ — новый одноразовый код на 5 минут. */
  backerShowQr: (voucherId: string) => QrPayload | string;
  /** Касса партнёра считывает QR (демо): погашение через эквайринг ВТБ, конверт «Награды бэкерам» уменьшается. */
  cashierRedeem: (voucherId: string, payload: QrPayload) => string | null;
  backerReview: (voucherId: string, text: string) => string | null;
  clearPendingHandoff: () => void;
};

function initialData(profileId: IndustryProfileId = "horeca"): AppData {
  return {
    ...createInitialState(profileId),
    ni: initialAppState,
    collect: COLLECT_SEED,
    taxSettings: { regime: "usn6" },
    pendingHandoff: null,
    biz: { mode: null, plan: null },
  };
}

/** Реестр сборов бизнеса для ядра Метронома. */
export function tenantLedger(collect: CollectState, tenantId: string, tax: TaxSettings) {
  const campaigns = Object.values(collect.campaigns).filter((campaign) => campaign.tenantId === tenantId);
  return buildCollectLedger(campaigns, Object.values(collect.vouchers), tax);
}

/** Переносит конверты сборов бизнеса в ядро Метронома и пересчитывает Safe-to-Spend. */
export function syncTenantIntoCore<T extends DemoState>(core: T, collect: CollectState, tenantId: string, tax: TaxSettings): T {
  const merged = applyCollectLedger(core, tenantLedger(collect, tenantId, tax));
  return { ...merged, ...recalculateState(merged, "Взносы сбора: конверты пересчитаны") };
}

/** Демо-часы: календарная дата демо (DEMO_NOW) + реальное время суток — журнал и сроки наград согласованы с сидом. */
export function demoNow(): string {
  return `${DEMO_NOW.slice(0, 10)}T${new Date().toISOString().slice(11)}`;
}

function newCommandMeta() {
  return { commandId: crypto.randomUUID(), at: demoNow() };
}

export const useAppStore = create<AppStore>()(
  persist(
    (set, get) => ({
      ...initialData(),
      dispatch: (action) => set((state) => demoReducer(state, action)),
      resetDemoScenario: (profileId) =>
        set({
          ...initialData(profileId),
          ni: niReducer(initialAppState, { type: "SWITCH_PROFILE", id: profileId }),
          biz: { mode: "rhythm", plan: null },
        }),
      resetDemoForProfile: (profileId) =>
        set((state) => ({ ...createInitialState(profileId), ni: state.ni, collect: state.collect, pendingHandoff: state.pendingHandoff })),
      niDispatch: (action) => set((state) => ({ ni: niReducer(state.ni, action) })),
      collectCommand: (campaignId, command, meta = newCommandMeta()) => {
        const state = get();
        const result = applyCampaignCommand(state.collect, campaignId, command, meta);
        if (result.state === state.collect) return result.error;
        const tenantId = result.state.campaigns[campaignId]?.tenantId;
        // Ядро Метронома открыто на одном бизнесе: конверты пересчитываются, если взнос пришёл в его сбор.
        set(
          tenantId === state.industryProfileId
            ? syncTenantIntoCore({ ...state, collect: result.state }, result.state, tenantId, state.taxSettings)
            : { collect: result.state },
        );
        return result.error;
      },
      collectCreate: (campaign) => {
        const result = createCampaign(get().collect, campaign, newCommandMeta());
        if (result.error === null) set({ collect: result.state });
        return result.error;
      },
      setPendingHandoff: (event) => set({ pendingHandoff: event }),
      setBiz: (patch) => set((state) => ({ biz: { ...state.biz, ...patch } })),
      backerShowQr: (voucherId) => {
        const state = get();
        const voucher = state.collect.vouchers[voucherId];
        if (!voucher) return "Ваучер не найден.";
        const meta = newCommandMeta();
        const shown = showVoucherQr(voucher, { backerId: DEMO_BACKER_ID, now: meta.at, nonce: crypto.randomUUID() });
        if (!shown.ok) return shown.error;
        set({ collect: updateVoucher(state.collect, shown.value.voucher, "qr_shown", meta) });
        return shown.value.payload;
      },
      cashierRedeem: (voucherId, payload) => {
        const state = get();
        const voucher = state.collect.vouchers[voucherId];
        if (!voucher) return "Ваучер не найден.";
        const meta = newCommandMeta();
        const redeemed = redeemVoucher(voucher, payload, { now: meta.at, acquiringTxId: `acq_${meta.commandId.slice(0, 8)}` });
        if (!redeemed.ok) return redeemed.error;
        const collect = updateVoucher(state.collect, redeemed.value, "redeemed", meta);
        set(
          voucher.tenantId === state.industryProfileId
            ? syncTenantIntoCore({ ...state, collect }, collect, voucher.tenantId, state.taxSettings)
            : { collect },
        );
        return null;
      },
      backerReview: (voucherId, text) => {
        const result = addReview(get().collect, { voucherId, backerId: DEMO_BACKER_ID, text }, newCommandMeta());
        if (result.error === null) set({ collect: result.state });
        return result.error;
      },
      clearPendingHandoff: () => set({ pendingHandoff: null }),
    }),
    {
      name: APP_STORAGE_KEY,
      version: STORE_VERSION,
      storage: createJSONStorage(() => {
        try {
          for (const key of LEGACY_KEYS) localStorage.removeItem(key);
        } catch {
          // приватный режим — работаем без хранения
        }
        return localStorage;
      }),
      // Устаревшая версия данных — начинаем с чистого демо, без функций в данных.
      migrate: () => initialData() as unknown as AppStore,
      partialize: (state) => ({
        schemaVersion: state.schemaVersion,
        industryProfileId: state.industryProfileId,
        providerMode: state.providerMode,
        scenarioId: state.scenarioId,
        businessStatus: state.businessStatus,
        loginStatus: state.loginStatus,
        connectedSources: state.connectedSources,
        obligations: state.obligations,
        cashEvents: state.cashEvents,
        envelopes: state.envelopes,
        reserveRule: state.reserveRule,
        preparedAction: state.preparedAction,
        clarificationChoice: state.clarificationChoice,
        clarificationApplied: state.clarificationApplied,
        completedEvents: state.completedEvents,
        currentAccountsTotal: state.currentAccountsTotal,
        committedTotal: state.committedTotal,
        safeToSpend: state.safeToSpend,
        campaignCommittedSlice: state.campaignCommittedSlice,
        forecastHorizonDays: state.forecastHorizonDays,
        processingIndex: state.processingIndex,
        lastRecalculatedAt: state.lastRecalculatedAt,
        recalculationHistory: state.recalculationHistory,
        auditTrail: state.auditTrail,
        selectedEnvelopeId: state.selectedEnvelopeId,
        llmExplanation: state.llmExplanation,
        llmExplanationSource: state.llmExplanationSource,
        featureToast: state.featureToast,
        ni: state.ni,
        collect: state.collect,
        taxSettings: state.taxSettings,
        pendingHandoff: state.pendingHandoff,
        biz: state.biz,
      }),
    },
  ),
);

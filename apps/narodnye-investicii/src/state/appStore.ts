"use client";

// Единственный клиентский стор продукта (SPEC 1 п. 1, 4.5): Метроном, «Народный предзаказ» и модуль «Сбор»
// живут в одном модуле и под одним ключом хранения. Передачи данных между зонами через отдельные ключи нет.
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { DemoState, IndustryProfileId } from "@m/domain/types";
import { demoReducer, recalculateState, type DemoAction } from "@m/domain/events/reducer";
import { createInitialState } from "@m/lib/demo/fixtures";
import {
  applyCampaignCommand,
  createCampaign,
  type NewCampaign,
  type CampaignCommand,
  type CollectState,
} from "@m/domain/collect/campaign";
import { applyCollectLedger, buildCollectLedger, type TaxSettings } from "@m/domain/collect/envelopes";
import { COLLECT_SEED } from "@m/lib/demo/collect-seed";
import { initialAppState } from "@/lib/mockData";
import { niReducer, type Action as NiAction } from "@/state/niReducer";
import type { AppState } from "@/types";

export const APP_STORAGE_KEY = "metronom-app";
const STORE_VERSION = 1;
/** Ключи до объединения сторов — удаляются при первом запуске. */
const LEGACY_KEYS = ["metronome-demo-state", "kontur-doveria-state", "handoff:campaign-closed"];

export type PendingHandoff = { campaignId: string; profileId: IndustryProfileId };

type AppData = DemoState & {
  ni: AppState;
  collect: CollectState;
  taxSettings: TaxSettings;
  /** Сбор, который автор открыл в Метрономе (раньше передавался через отдельный ключ localStorage). */
  pendingHandoff: PendingHandoff | null;
};

export type AppStore = AppData & {
  dispatch: (action: DemoAction) => void;
  resetDemoForProfile: (profileId: IndustryProfileId) => void;
  niDispatch: (action: NiAction) => void;
  /** Команда автомату сбора; при взносах ядро пересчитывает конверты «Награды бэкерам» и «Налог со сбора». */
  collectCommand: (campaignId: string, command: CampaignCommand, meta?: { commandId: string; at: string }) => string | null;
  /** Черновик сбора (draft) через автомат. */
  collectCreate: (campaign: NewCampaign) => string | null;
  setPendingHandoff: (event: PendingHandoff) => void;
  clearPendingHandoff: () => void;
};

function initialData(profileId: IndustryProfileId = "horeca"): AppData {
  return {
    ...createInitialState(profileId),
    ni: initialAppState,
    collect: COLLECT_SEED,
    taxSettings: { regime: "usn6" },
    pendingHandoff: null,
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

function newCommandMeta() {
  return { commandId: crypto.randomUUID(), at: new Date().toISOString() };
}

export const useAppStore = create<AppStore>()(
  persist(
    (set, get) => ({
      ...initialData(),
      dispatch: (action) => set((state) => demoReducer(state, action)),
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
      }),
    },
  ),
);

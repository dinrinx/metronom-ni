"use client";

// Единственный клиентский стор продукта (SPEC 1 п. 1, 4.5): Метроном, «Народный предзаказ» и модуль «Сбор»
// живут в одном модуле и под одним ключом хранения. Передачи данных между зонами через отдельные ключи нет.
import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import type { DemoState, IndustryProfileId } from "@m/domain/types";
import { demoReducer, recalculateState, type DemoAction } from "@m/domain/events/reducer";
import { createInitialState } from "@m/lib/demo/fixtures";
import {
  EMPTY_COLLECT_STATE,
  applyCampaignCommand,
  type CampaignCommand,
  type CollectState,
} from "@m/domain/collect/campaign";
import { buildCampaignLedger, upsertCampaignLedger, type TaxSettings } from "@m/domain/collect/envelopes";
import type { CampaignClosed } from "@m/lib/handoff/campaign-closed";
import { initialAppState } from "@/lib/mockData";
import { niReducer, type Action as NiAction } from "@/state/niReducer";
import type { AppState } from "@/types";

export const APP_STORAGE_KEY = "metronom-app";
const STORE_VERSION = 1;
/** Ключи до объединения сторов — удаляются при первом запуске. */
const LEGACY_KEYS = ["metronome-demo-state", "kontur-doveria-state", "handoff:campaign-closed"];

type AppData = DemoState & {
  ni: AppState;
  collect: CollectState;
  taxSettings: TaxSettings;
  /** Закрытый сбор, ожидающий приёмки в Метрономе (раньше передавался через отдельный ключ localStorage). */
  pendingHandoff: CampaignClosed | null;
};

export type AppStore = AppData & {
  dispatch: (action: DemoAction) => void;
  resetDemoForProfile: (profileId: IndustryProfileId) => void;
  niDispatch: (action: NiAction) => void;
  /** Команда автомату сбора; при взносах ядро пересчитывает конверты «Награды бэкерам» и «Налог со сбора». */
  collectCommand: (campaignId: string, command: CampaignCommand, meta?: { commandId: string; at: string }) => string | null;
  setPendingHandoff: (event: CampaignClosed) => void;
  clearPendingHandoff: () => void;
};

function initialData(profileId: IndustryProfileId = "horeca"): AppData {
  return {
    ...createInitialState(profileId),
    ni: initialAppState,
    collect: EMPTY_COLLECT_STATE,
    taxSettings: { regime: "usn6" },
    pendingHandoff: null,
  };
}

/** Переносит записи сбора в ядро Метронома и пересчитывает Safe-to-Spend. */
export function syncCampaignIntoCore<T extends DemoState>(core: T, collect: CollectState, campaignId: string, tax: TaxSettings): T {
  const campaign = collect.campaigns[campaignId];
  if (!campaign) return core;
  const entries = buildCampaignLedger(campaign, Object.values(collect.vouchers), tax);
  const merged = upsertCampaignLedger(core, campaignId, entries);
  return { ...merged, ...recalculateState(merged, `Сбор «${campaign.title}»: конверты пересчитаны`) };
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
        set(syncCampaignIntoCore({ ...state, collect: result.state }, result.state, campaignId, state.taxSettings));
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

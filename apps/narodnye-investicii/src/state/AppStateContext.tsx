"use client";

import { useEffect, useState, type ReactNode } from "react";
import type { CampaignCommand, CollectState, NewCampaign } from "@m/domain/collect/campaign";
import type { Campaign } from "@m/domain/collect/types";
import { COLLECT_SEED } from "@m/lib/demo/collect-seed";
import { initialAppState } from "@/lib/mockData";
import { useAppStore } from "@/state/appStore";
import type { Action } from "@/state/niReducer";
import type { AppState, BusinessProfile } from "@/types";

// Зона «Народный предзаказ» читает и пишет общий стор (src/state/appStore.ts). Отдельного хранилища нет.

export function AppStateProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function useAppState(): {
  state: AppState;
  dispatch: (action: Action) => void;
  activeProfile: BusinessProfile;
  collect: CollectState;
  /** Сборы активного бизнеса (tenant) из модуля «Сбор», новые сверху. */
  campaigns: Campaign[];
  collectCommand: (campaignId: string, command: CampaignCommand) => string | null;
  openInMetronom: (campaignId: string) => void;
  createCampaign: (campaign: NewCampaign) => string | null;
} {
  const stored = useAppStore((store) => store.ni);
  const storedCollect = useAppStore((store) => store.collect);
  const dispatch = useAppStore((store) => store.niDispatch);
  const collectCommand = useAppStore((store) => store.collectCommand);
  const setPendingHandoff = useAppStore((store) => store.setPendingHandoff);
  const collectCreate = useAppStore((store) => store.collectCreate);
  // Первый рендер совпадает с серверным (сид-данные), сохранённое состояние подставляется после монтирования.
  const [mounted, setMounted] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- однократный флаг гидрации
  useEffect(() => setMounted(true), []);
  // Один профиль бизнеса (SPEC 1 п. 1): «Народный предзаказ» работает с тем бизнесом, что открыт в Метрономе.
  const coreProfileId = useAppStore((store) => store.industryProfileId);
  const base = mounted ? stored : initialAppState;
  const state = { ...base, activeProfileId: mounted ? coreProfileId : "horeca" as const };
  const collect = mounted ? storedCollect : COLLECT_SEED;
  const activeProfile = state.profiles[state.activeProfileId];
  const campaigns = Object.values(collect.campaigns)
    .filter((campaign) => campaign.tenantId === activeProfile.id)
    .reverse();

  return {
    state,
    dispatch,
    activeProfile,
    collect,
    campaigns,
    collectCommand: (campaignId, command) => collectCommand(campaignId, command),
    openInMetronom: (campaignId) => setPendingHandoff({ campaignId, profileId: activeProfile.id }),
    createCampaign: (campaign) => collectCreate(campaign),
  };
}

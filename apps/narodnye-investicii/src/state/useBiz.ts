"use client";

import { useEffect, useState } from "react";
import { COLLECT_SEED } from "@m/lib/demo/collect-seed";
import { createInitialState } from "@m/lib/demo/fixtures";
import { initialAppState } from "@/lib/mockData";
import { buildBizSnapshot } from "@/lib/bizSnapshot";
import { useAppStore, type BizState } from "@/state/appStore";

const SERVER_CORE = createInitialState("horeca");
const SERVER_BIZ: BizState = { mode: null, plan: null };

/** Данные кабинета предпринимателя из общего стора; до монтирования — сид (как на сервере). */
export function useBiz() {
  const store = useAppStore();
  const [mounted, setMounted] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- однократный флаг гидрации
  useEffect(() => setMounted(true), []);

  const ni = mounted ? store.ni : initialAppState;
  const collect = mounted ? store.collect : COLLECT_SEED;
  const core = mounted ? store : SERVER_CORE;
  const biz = mounted ? store.biz : SERVER_BIZ;
  // Один профиль бизнеса: тот, что открыт в Метрономе.
  const tenantId = core.industryProfileId;
  const snapshot = buildBizSnapshot(core, collect, tenantId, store.taxSettings);
  const campaigns = Object.values(collect.campaigns)
    .filter((campaign) => campaign.tenantId === tenantId)
    .reverse();

  return { mounted, store, ni, collect, biz, tenantId, profile: ni.profiles[tenantId], snapshot, campaigns };
}

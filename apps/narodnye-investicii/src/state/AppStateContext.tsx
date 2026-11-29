"use client";

import { useEffect, useState, type ReactNode } from "react";
import { initialAppState } from "@/lib/mockData";
import { useAppStore } from "@/state/appStore";
import type { Action } from "@/state/niReducer";
import type { AppState, BusinessProfile } from "@/types";

// Зона «Народный предзаказ» читает и пишет общий стор (src/state/appStore.ts). Отдельного хранилища нет.

export function AppStateProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

export function useAppState(): { state: AppState; dispatch: (action: Action) => void; activeProfile: BusinessProfile } {
  const stored = useAppStore((store) => store.ni);
  const dispatch = useAppStore((store) => store.niDispatch);
  // Первый рендер совпадает с серверным (сид-данные), сохранённое состояние подставляется после монтирования.
  const [mounted, setMounted] = useState(false);
  // eslint-disable-next-line react-hooks/set-state-in-effect -- однократный флаг гидрации
  useEffect(() => setMounted(true), []);
  const state = mounted ? stored : initialAppState;
  return { state, dispatch, activeProfile: state.profiles[state.activeProfileId] };
}

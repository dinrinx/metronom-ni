"use client";

// Стор Метронома — это общий стор продукта (src/state/appStore.ts): один модуль и один ключ хранения.
import { useAppStore, type AppStore } from "@/state/appStore";

export const useDemoStore = useAppStore;
export type DemoStoreState = AppStore;

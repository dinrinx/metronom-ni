import { INDUSTRY_PROFILES } from "@m/lib/industry/profiles";
import { initialAppState } from "@/lib/mockData";

/** Название и юридическое имя продавца для витрины (SPEC 2.6). Синтетические данные. */
export function sellerFor(tenantId: string) {
  const id = tenantId as keyof typeof INDUSTRY_PROFILES;
  const profile = initialAppState.profiles[id];
  return {
    name: INDUSTRY_PROFILES[id]?.businessLabel ?? "Продавец",
    legalName: profile ? `${profile.legalForm} ${profile.ownerName}` : "—",
  };
}

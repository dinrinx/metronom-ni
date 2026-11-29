"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { INDUSTRY_PROFILES } from "@m/lib/industry/profiles";
import type { IndustryId } from "@/types";
import { useBiz } from "@/state/useBiz";
import { BizShell } from "./_components/BizShell";

const PROFILES: IndustryId[] = ["horeca", "beauty", "retail"];

/** Шаг 1 CJM (SPEC 2.8): один вопрос на входе → режим «Ритм» или «План». */
export default function BizEntryPage() {
  const router = useRouter();
  const { mounted, biz, store } = useBiz();
  const [working, setWorking] = useState(false);

  useEffect(() => {
    if (mounted && biz.mode) router.replace("/biz/today");
  }, [biz.mode, mounted, router]);

  function chooseProfile(id: IndustryId) {
    store.niDispatch({ type: "SWITCH_PROFILE", id });
    store.setBiz({ mode: "rhythm" });
    router.push("/biz/today");
  }

  return (
    <BizShell>
      <div className="flex flex-col px-6 py-8">
        <h1 className="text-h1 text-ink">Ваш бизнес уже работает?</h1>
        <p className="mt-2 text-body text-text-secondary">От ответа зависит, как Метроном считает деньги.</p>

        {!working ? (
          <div className="mt-8 flex flex-col gap-3">
            <Button fullWidth onClick={() => setWorking(true)}>
              Бизнес уже работает
            </Button>
            <Button fullWidth variant="secondary" onClick={() => router.push("/biz/plan")}>
              Только запускаюсь
            </Button>
          </div>
        ) : (
          <>
            <p className="mt-8 text-body text-text-secondary">
              Счёт ВТБ уже подключён. Выберите демо-бизнес — агент найдёт аренду, налоги и зарплату, вы только подтвердите.
            </p>
            <div className="mt-4 flex flex-col gap-3">
              {PROFILES.map((id) => (
                <button key={id} onClick={() => chooseProfile(id)} className="text-left">
                  <Card>
                    <p className="text-card-title text-ink">{INDUSTRY_PROFILES[id].businessLabel}</p>
                    <p className="mt-1 text-caption text-text-secondary">Режим «Ритм»: Safe-to-Spend, конверты, прогноз</p>
                  </Card>
                </button>
              ))}
            </div>
          </>
        )}
      </div>
    </BizShell>
  );
}

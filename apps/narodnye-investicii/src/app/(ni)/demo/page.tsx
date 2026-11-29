"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type { IndustryId } from "@/types";
import { useAppStore } from "@/state/appStore";

type Scenario = { id: string; title: string; profile: IndustryId; start: string; steps: { text: string; href?: string }[] };

// Демо-сценарии на синтетике (SPEC 5). Кнопка сбрасывает общий стор к сиду и открывает первый экран.
const SCENARIOS: Scenario[] = [
  {
    id: "e2e",
    title: "1. Сквозной: трата → предзаказ → выплата → погашение ваучера",
    profile: "horeca",
    start: "/biz/purchase?amount=280000&supplier=%D0%9E%D0%9E%D0%9E%20%C2%AB%D0%9A%D0%BE%D1%84%D0%B5-%D0%A2%D0%B5%D1%85%D0%BD%D0%B8%D0%BA%D0%B0%C2%BB",
    steps: [
      { text: "«Проверить трату» → вариант «Предзаказ у своих клиентов»." },
      { text: "Мастер: «Дальше: награды» → «Дальше: предпросмотр» → «На модерацию» → «Демо-модерация: одобрить»." },
      { text: "«Как бэкеры видят сбор в ВТБ Онлайн» → «Поддержать» → «Дальше» → «Оплатить»." },
      { text: "Вернуться в сбор (Метроном → Цели) → «Демо: бэкеры добрали до цели».", href: "/ni/campaigns" },
      { text: "«Начать выплаты поставщику» → «Подтвердить оплату …» → сбор «Выполнен»." },
      { text: "Запомнить «Награды бэкерам» в конвертах Метронома.", href: "/envelopes" },
      { text: "«Мои награды» → «Показать QR» → «Касса считала QR (демо)».", href: "/backer/rewards" },
      { text: "Конверты Метронома: «Награды бэкерам» уменьшился на себестоимость награды.", href: "/envelopes" },
    ],
  },
  {
    id: "attack",
    title: "2. Атака: смена реквизитов после публикации",
    profile: "horeca",
    start: "/ni/campaigns/horeca-espresso?from=metronom",
    steps: [
      { text: "Сбор «Вторая кофемашина» дошёл до цели → «Начать выплаты поставщику»." },
      { text: "«Демо-атака: сменить реквизиты поставщика» → сбор «На паузе», уведомлено 60 бэкеров." },
      { text: "«Подтвердить оплату …» → Policy Engine: «Запрещено · правило 6»." },
    ],
  },
  {
    id: "shortfall",
    title: "3. Недобор: дедлайн → автоматический возврат",
    profile: "horeca",
    start: "/ni/campaigns/horeca-terrace?from=metronom",
    steps: [
      { text: "Сбор «Летняя веранда» набрал 54 000 из 150 000 ₽ → «Демо: наступил дедлайн»." },
      { text: "Сбор «Деньги возвращены»: возвраты всем 18 бэкерам, журнал failed → refunding → refunded." },
    ],
  },
];

export default function DemoScenariosPage() {
  const router = useRouter();
  const resetDemoScenario = useAppStore((store) => store.resetDemoScenario);

  return (
    <div className="flex justify-center bg-surface">
      <div className="w-full max-w-md bg-white px-6 py-8">
        <h1 className="text-h1 text-ink">Демо-сценарии</h1>
        <p className="mt-2 text-body text-text-secondary">Кнопка «Начать» сбрасывает демо к исходным синтетическим данным.</p>
        <div className="mt-6 flex flex-col gap-4">
          {SCENARIOS.map((scenario) => (
            <Card key={scenario.id}>
              <p className="text-card-title text-ink">{scenario.title}</p>
              <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5">
                {scenario.steps.map((step) => (
                  <li key={step.text} className="text-caption text-text-secondary">
                    {step.href ? (
                      <Link href={step.href} className="underline underline-offset-2">
                        {step.text}
                      </Link>
                    ) : (
                      step.text
                    )}
                  </li>
                ))}
              </ol>
              <div className="mt-3">
                <Button
                  fullWidth
                  data-testid={`demo-start-${scenario.id}`}
                  onClick={() => {
                    resetDemoScenario(scenario.profile);
                    router.push(scenario.start);
                  }}
                >
                  Начать
                </Button>
              </div>
            </Card>
          ))}
        </div>
      </div>
    </div>
  );
}

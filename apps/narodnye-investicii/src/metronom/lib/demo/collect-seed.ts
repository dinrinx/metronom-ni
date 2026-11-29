// Синтетические сборы для демо (SPEC 4.4): активный, дошедший до цели, завершённый и на паузе.
// Строятся теми же командами автомата, что и в интерфейсе, поэтому журнал и ваучеры согласованы.
import type { IndustryProfileId } from "@m/domain/types";
import {
  EMPTY_COLLECT_STATE,
  addReview,
  applyCampaignCommand,
  createCampaign,
  updateVoucher,
  type CampaignCommand,
  type CollectState,
} from "@m/domain/collect/campaign";
import type { Campaign, Reward, Supplier } from "@m/domain/collect/types";
import { redeemVoucher, showVoucherQr } from "@m/domain/collect/voucher";

type SeedSpec = {
  id: string;
  tenantId: IndustryProfileId;
  title: string;
  goalAmount: number;
  deadline: string;
  supplier: Omit<Supplier, "verified" | "zsk">;
  reward: Reward;
  stages: { title: string; amount: number }[];
  backers: number;
  then: CampaignCommand[];
  /** Сколько ваучеров погашено (в срок) и отзывы получивших награду — для «Истории обещаний». */
  redeemed?: number;
  reviews?: string[];
};

const SEEDS: SeedSpec[] = [
  {
    id: "horeca-espresso",
    tenantId: "horeca",
    title: "Вторая кофемашина для точки",
    goalAmount: 240_000,
    deadline: "2026-08-25",
    supplier: { id: "sup_coffee_tech", name: "ООО «Кофе-Техника» (синт.)", inn: "7700000011", requisites: { accountNumber: "40702810000000000011", bik: "044525000" } },
    reward: { kind: "goods", title: "Абонемент на 10 кофе", unitPrice: 4_000, unitCost: 1_600, deadline: "2026-10-15" },
    stages: [
      { title: "Предоплата поставщику", amount: 160_000 },
      { title: "Остаток после доставки", amount: 80_000 },
    ],
    backers: 60,
    then: [],
  },
  {
    id: "horeca-terrace",
    tenantId: "horeca",
    title: "Летняя веранда",
    goalAmount: 150_000,
    deadline: "2026-09-10",
    supplier: { id: "sup_terrace", name: "ООО «Веранда-Строй» (синт.)", inn: "7700000012", requisites: { accountNumber: "40702810000000000012", bik: "044525000" } },
    reward: { kind: "goods", title: "Сет завтраков на двоих", unitPrice: 3_000, unitCost: 1_200, deadline: "2026-11-01" },
    stages: [{ title: "Мебель и навес", amount: 150_000 }],
    backers: 18,
    then: [],
  },
  {
    id: "beauty-manicure",
    tenantId: "beauty",
    title: "Аппарат для аппаратного маникюра",
    goalAmount: 90_000,
    deadline: "2026-07-20",
    supplier: { id: "sup_beauty_eq", name: "ООО «Бьюти-Оборудование» (синт.)", inn: "7700000021", requisites: { accountNumber: "40702810000000000021", bik: "044525000" } },
    reward: { kind: "goods", title: "Маникюр со скидкой", unitPrice: 3_000, unitCost: 1_100, deadline: "2026-09-30" },
    stages: [{ title: "Аппарат", amount: 90_000 }],
    backers: 30,
    then: [
      { type: "start_payouts" },
      { type: "pay_stage", stageId: "beauty-manicure:stage:1", amount: 90_000, recipientAccountId: "40702810000000000021", authorConfirmed: true },
    ],
    redeemed: 27,
    reviews: ["Сделали в срок, всё как обещали", "Аппарат правда классный, ногти идеальные", "Записалась без очереди, спасибо"],
  },
  {
    id: "retail-hoodies",
    tenantId: "retail",
    title: "Партия худи локального бренда",
    goalAmount: 200_000,
    deadline: "2026-09-05",
    supplier: { id: "sup_textile", name: "ООО «Текстиль-Пошив» (синт.)", inn: "7700000031", requisites: { accountNumber: "40702810000000000031", bik: "044525000" } },
    reward: { kind: "goods", title: "Худи из первой партии", unitPrice: 5_000, unitCost: 2_200, deadline: "2026-10-20" },
    stages: [{ title: "Пошив партии", amount: 200_000 }],
    backers: 24,
    then: [{ type: "change_requisites", requisites: { accountNumber: "40702810000000000999", bik: "044525000" } }],
  },
];

function seedOne(state: CollectState, spec: SeedSpec): CollectState {
  let n = 0;
  const meta = () => {
    n += 1;
    const minute = String(n % 60).padStart(2, "0");
    return { commandId: `seed:${spec.id}:${n}`, at: `2026-08-0${1 + (n % 9)}T10:${minute}:00.000Z` };
  };
  const base: Omit<Campaign, "state" | "publishedFingerprint" | "pauseReasons" | "pausedFrom" | "contributions" | "complaints" | "amlFlag"> = {
    id: spec.id,
    tenantId: spec.tenantId,
    authorId: `author_${spec.tenantId}`,
    authorAccountId: `40802810000000000${spec.tenantId === "horeca" ? "101" : spec.tenantId === "beauty" ? "102" : "103"}`,
    title: spec.title,
    goalAmount: spec.goalAmount,
    deadline: spec.deadline,
    supplier: { ...spec.supplier, verified: true, zsk: "green" },
    authorZsk: "green",
    reward: spec.reward,
    stages: spec.stages.map((stage, index) => ({ id: `${spec.id}:stage:${index + 1}`, title: stage.title, amount: stage.amount, paid: false })),
  };

  let next = createCampaign(state, base, meta()).state;
  const run = (command: CampaignCommand) => {
    next = applyCampaignCommand(next, spec.id, command, meta()).state;
  };
  run({ type: "submit" });
  run({ type: "approve" });
  for (let index = 1; index <= spec.backers; index += 1) {
    run({ type: "contribute", contributionId: `${spec.id}:k${index}`, backerId: `backer_${String(index).padStart(3, "0")}`, amount: spec.reward.unitPrice });
  }
  spec.then.forEach(run);

  const vouchers = Object.values(next.vouchers).filter((voucher) => voucher.campaignId === spec.id);
  vouchers.slice(0, spec.redeemed ?? 0).forEach((voucher, index) => {
    const at = `2026-08-${String(10 + (index % 15)).padStart(2, "0")}T12:00:00.000Z`;
    const shown = showVoucherQr(voucher, { backerId: voucher.backerId, now: at, nonce: `seed-${voucher.id}` });
    if (!shown.ok) return;
    const redeemed = redeemVoucher(shown.value.voucher, shown.value.payload, { now: at, acquiringTxId: `acq_seed_${index + 1}` });
    if (redeemed.ok) next = updateVoucher(next, redeemed.value, "redeemed", meta());
  });
  (spec.reviews ?? []).forEach((text, index) => {
    const voucher = vouchers[index];
    if (voucher) next = addReview(next, { voucherId: voucher.id, backerId: voucher.backerId, text }, meta()).state;
  });
  return next;
}

export function buildCollectSeed(): CollectState {
  return SEEDS.reduce(seedOne, EMPTY_COLLECT_STATE);
}

export const COLLECT_SEED = buildCollectSeed();

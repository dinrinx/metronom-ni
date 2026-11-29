import type { IndustryId } from "@/types";

export interface NicheMeta {
  id: IndustryId;
  label: string;
  glyph: string;
  badgeBg: string;
}

export const NICHES: NicheMeta[] = [
  { id: "beauty", label: "Бьюти", glyph: "✨", badgeBg: "bg-[var(--color-danger-soft)]" },
  { id: "horeca", label: "HoReCa", glyph: "☕", badgeBg: "bg-[var(--color-primary-soft)]" },
  { id: "retail", label: "Розница", glyph: "🛍️", badgeBg: "bg-[var(--color-primary-soft)]" },
];

export interface NicheRecommendation {
  heading: string;
  products: { name: string; solid?: boolean; glyph?: string }[];
  body: string;
}

export const NICHE_RECOMMENDATIONS: Record<IndustryId, NicheRecommendation> = {
  beauty: {
    heading: "Касса партнёра + приём с телефона",
    products: [{ name: "Касса партнёра", solid: true }, { name: "Приём оплаты с телефона", glyph: "📱" }],
    body: "В бьюти чаще всего платят картой прямо в кресле мастера — без кассы это касса «в тени». Касса партнёра (iiko, r_keeper, YCLIENTS) легализует расчёты, а приём с телефона убирает терминал из бюджета первого месяца.",
  },
  horeca: {
    heading: "Приём с телефона + СБП без эквайринга",
    products: [{ name: "Приём оплаты с телефона", glyph: "📱" }, { name: "СБП без эквайринга", solid: true }],
    body: "В фудтраке важна скорость расчёта на месте: приём с телефона работает без терминала, а СБП без эквайринга убирает комиссию с каждого перевода в мобильном потоке.",
  },
  retail: {
    heading: "Облачная касса + эквайринг ВТБ",
    products: [{ name: "Облачная касса", solid: true }, { name: "Эквайринг ВТБ", glyph: "💳" }],
    body: "После ухода с маркетплейса нужен свой канал приёма оплаты и учёта: облачная касса ведёт номенклатуру без привязки к одной точке продаж, а эквайринг ВТБ принимает платежи с сайта и соцсетей.",
  },
};

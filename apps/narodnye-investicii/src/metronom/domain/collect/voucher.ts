// Автомат ваучера (SPEC 2.4): issued → redeemed | refunded. QR одноразовый, привязан к бэкеру, живёт 5 минут.
import type { Money } from "@m/domain/types";

export type VoucherState = "issued" | "redeemed" | "refunded";

export const QR_TTL_MS = 5 * 60 * 1000;
export const COMPENSATION_SHARE = 0.5;

export type VoucherQr = { nonce: string; issuedAt: string; expiresAt: string; used: boolean };

/** То, что зашито в QR и считывается кассой. */
export type QrPayload = { voucherId: string; backerId: string; nonce: string; expiresAt: string };

export type Voucher = {
  id: string;
  tenantId: string;
  campaignId: string;
  contributionId: string;
  /** Именной и непередаваемый: владелец не меняется. */
  backerId: string;
  title: string;
  unitPrice: Money;
  unitCost: Money;
  deadline: string;
  state: VoucherState;
  qr: VoucherQr | null;
  acquiringTxId: string | null;
  compensation: { amount: Money; at: string } | null;
};

export type VoucherResult<T> = { ok: true; value: T } | { ok: false; error: string };

export function issueVoucher(input: Omit<Voucher, "state" | "qr" | "acquiringTxId" | "compensation">): Voucher {
  return { ...input, state: "issued", qr: null, acquiringTxId: null, compensation: null };
}

/** Генерируется при каждом показе: новый nonce делает все прежние QR (скриншоты) недействительными. */
export function showVoucherQr(
  voucher: Voucher,
  input: { backerId: string; now: string; nonce: string },
): VoucherResult<{ voucher: Voucher; payload: QrPayload }> {
  if (voucher.state !== "issued") return { ok: false, error: "Ваучер уже погашен или возвращён." };
  if (input.backerId !== voucher.backerId) return { ok: false, error: "Ваучер именной: показать QR может только его владелец." };

  const expiresAt = new Date(Date.parse(input.now) + QR_TTL_MS).toISOString();
  const qr: VoucherQr = { nonce: input.nonce, issuedAt: input.now, expiresAt, used: false };
  return {
    ok: true,
    value: {
      voucher: { ...voucher, qr },
      payload: { voucherId: voucher.id, backerId: voucher.backerId, nonce: input.nonce, expiresAt },
    },
  };
}

/** Погашение через эквайринг ВТБ (заглушка): связывает voucher_id с acquiring_tx_id, одна компенсация 50%. */
export function redeemVoucher(
  voucher: Voucher,
  scanned: QrPayload,
  input: { now: string; acquiringTxId: string },
): VoucherResult<Voucher> {
  if (voucher.state !== "issued") return { ok: false, error: "Ваучер уже погашен или возвращён." };
  if (scanned.voucherId !== voucher.id || scanned.backerId !== voucher.backerId) {
    return { ok: false, error: "QR не принадлежит этому ваучеру или бэкеру." };
  }
  const qr = voucher.qr;
  if (!qr || qr.nonce !== scanned.nonce) return { ok: false, error: "QR устарел: покажите новый." };
  if (qr.used) return { ok: false, error: "QR уже использован." };
  if (Date.parse(input.now) > Date.parse(qr.expiresAt)) return { ok: false, error: "Срок QR (5 минут) истёк." };

  return {
    ok: true,
    value: {
      ...voucher,
      state: "redeemed",
      qr: { ...qr, used: true },
      acquiringTxId: input.acquiringTxId,
      compensation: voucher.compensation ?? { amount: Math.round(voucher.unitCost * COMPENSATION_SHARE), at: input.now },
    },
  };
}

/** issued → refunded: при failed-сборе или по запросу до погашения. */
export function refundVoucher(voucher: Voucher): VoucherResult<Voucher> {
  if (voucher.state === "refunded") return { ok: true, value: voucher };
  if (voucher.state !== "issued") return { ok: false, error: "Погашенный ваучер вернуть нельзя." };
  return { ok: true, value: { ...voucher, state: "refunded", qr: null } };
}

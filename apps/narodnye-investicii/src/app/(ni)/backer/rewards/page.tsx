"use client";

import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { Input } from "@/components/ui/Input";
import { CAMPAIGN_STATE_LABEL } from "@/lib/campaignView";
import { formatDate } from "@/lib/format";
import type { QrPayload, Voucher } from "@m/domain/collect/voucher";
import { DEMO_BACKER_ID } from "@/state/appStore";
import { backerVouchers } from "@m/domain/access/access";
import { useBiz } from "@/state/useBiz";
import { BackerShell } from "../_components/BackerShell";
import { QrPattern } from "../_components/QrPattern";

const VOUCHER_LABEL: Record<Voucher["state"], string> = { issued: "Ждёт выдачи", redeemed: "Получена", refunded: "Деньги возвращены" };

function secondsLeft(shownAt: number, now: number) {
  const ttl = 5 * 60;
  return Math.max(0, Math.min(ttl, Math.round(ttl - (now - shownAt) / 1000)));
}

function VoucherCard({ voucher }: { voucher: Voucher }) {
  const { collect, store } = useBiz();
  const campaign = collect.campaigns[voucher.campaignId];
  const [qr, setQr] = useState<QrPayload | null>(null);
  const [now, setNow] = useState(() => Date.now());
  const [shownAt, setShownAt] = useState(0);
  const [message, setMessage] = useState<string | null>(null);
  const [review, setReview] = useState("");
  const hasReview = collect.reviews.some((item) => item.voucherId === voucher.id);
  const canRefund = voucher.state === "issued" && (campaign?.state === "active" || campaign?.state === "paused");

  useEffect(() => {
    if (!qr) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [qr]);

  const left = qr ? secondsLeft(shownAt, now) : 0;

  return (
    <Card>
      <div className="flex items-center justify-between">
        <span className="text-caption text-text-secondary">{campaign?.title}</span>
        <span className="text-caption font-semibold text-ink" data-testid="voucher-state">{VOUCHER_LABEL[voucher.state]}</span>
      </div>
      <p className="mt-1 text-body font-semibold text-ink">{voucher.title}</p>
      <p className="mt-1 text-caption text-text-secondary">
        Сбор: {campaign ? CAMPAIGN_STATE_LABEL[campaign.state] : "—"} · выдача до {formatDate(voucher.deadline)}
      </p>

      {voucher.state === "issued" && (
        <div className="mt-3 flex flex-col gap-2">
          {qr && left > 0 ? (
            <div className="flex flex-col items-center gap-2">
              <QrPattern token={qr.nonce} />
              <p className="text-caption text-text-secondary">Одноразовый QR · действует ещё {Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</p>
              <Button
                fullWidth
                variant="secondary"
                onClick={() => {
                  const error = store.cashierRedeem(voucher.id, qr);
                  setMessage(error ?? "Награда выдана. Касса партнёра провела погашение через эквайринг ВТБ.");
                  setQr(null);
                }}
              >
                Касса считала QR (демо)
              </Button>
            </div>
          ) : (
            <Button
              fullWidth
              onClick={() => {
                const result = store.backerShowQr(voucher.id);
                if (typeof result === "string") setMessage(result);
                else {
                  const shown = Date.now();
                  setQr(result);
                  setShownAt(shown);
                  setNow(shown);
                }
              }}
            >
              Показать QR
            </Button>
          )}
          {canRefund && (
            <Button
              fullWidth
              variant="ghost"
              onClick={() => setMessage(store.collectCommand(voucher.campaignId, { type: "refund_voucher", voucherId: voucher.id, backerId: DEMO_BACKER_ID }) ?? "Возврат оформлен.")}
            >
              Вернуть деньги
            </Button>
          )}
        </div>
      )}

      {voucher.state === "redeemed" && !hasReview && (
        <div className="mt-3 flex flex-col gap-2">
          <Input placeholder="Отзыв о награде" value={review} onChange={(e) => setReview(e.target.value)} />
          <Button variant="secondary" fullWidth onClick={() => setMessage(store.backerReview(voucher.id, review) ?? "Спасибо за отзыв.")}>
            Оставить отзыв
          </Button>
        </div>
      )}
      {message && <p className="mt-2 text-caption text-text-secondary" role="status">{message}</p>}
    </Card>
  );
}

/** Путь бэкера, шаг 4: «Мои награды» — статус сбора, уведомления банка, QR, отзыв, «Вернуть деньги». */
export default function BackerRewardsPage() {
  const { collect } = useBiz();
  // Бэкер видит только свои ваучеры.
  const vouchers = backerVouchers(collect, DEMO_BACKER_ID);
  const notifications = collect.notifications.filter((item) => item.backerId === DEMO_BACKER_ID).slice(-5).reverse();
  return (
    <BackerShell tab="rewards">
      <div className="flex flex-col gap-3 px-6 py-6">
        <h1 className="text-h1 text-ink">Мои награды</h1>
        {notifications.length > 0 && (
          <Card>
            <p className="text-caption uppercase text-text-secondary">Уведомления от банка</p>
            {notifications.map((item, index) => (
              <p key={index} className="mt-1 text-caption text-ink">{item.text}</p>
            ))}
          </Card>
        )}
        {vouchers.length === 0 && <p className="text-body text-text-secondary">Наград пока нет — поддержите предзаказ рядом с вами.</p>}
        {vouchers.map((voucher) => (
          <VoucherCard key={voucher.id} voucher={voucher} />
        ))}
      </div>
    </BackerShell>
  );
}

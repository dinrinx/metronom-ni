"use client";

import { useSearchParams } from "next/navigation";
import { Suspense, useState } from "react";
import { BottomNav } from "@/components/ui/BottomNav";
import { useAppState } from "@/state/AppStateContext";
import { CampaignListScreen } from "./_components/CampaignListScreen";
import { CompensationScreen } from "./_components/CompensationScreen";
import { PaymentConfirmScreen } from "./_components/PaymentConfirmScreen";
import { StabilityFundScreen } from "./_components/StabilityFundScreen";

type View = "list" | "payment" | "compensation" | "fund";

function CampaignsPageInner() {
  const searchParams = useSearchParams();
  const initialView = searchParams.get("view") === "fund" ? "fund" : "list";
  const { activeProfile, campaigns } = useAppState();
  const [view, setView] = useState<View>(initialView);

  return (
    <div className="flex justify-center bg-surface md:h-full">
      <div className="w-full max-w-md bg-white pb-28">
        {view === "list" && (
          <CampaignListScreen
            profile={activeProfile}
            campaigns={campaigns}
            onOpenLastPayment={() => setView("payment")}
            onOpenFund={() => setView("fund")}
          />
        )}

        {view === "payment" && (
          <PaymentConfirmScreen
            transaction={activeProfile.lastTransaction}
            onBack={() => setView("list")}
            onNext={() => setView("compensation")}
          />
        )}

        {view === "compensation" && (
          <CompensationScreen
            transaction={activeProfile.lastTransaction}
            onBack={() => setView("payment")}
            onDone={() => setView("list")}
          />
        )}

        {view === "fund" && (
          <StabilityFundScreen
            amount={activeProfile.stabilityFund}
            history={activeProfile.stabilityFundHistory}
            onBack={() => setView("list")}
          />
        )}

      </div>
      <BottomNav active="payments" />
    </div>
  );
}

export default function CampaignsPage() {
  return (
    <Suspense fallback={null}>
      <CampaignsPageInner />
    </Suspense>
  );
}

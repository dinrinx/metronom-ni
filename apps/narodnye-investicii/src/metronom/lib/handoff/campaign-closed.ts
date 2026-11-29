export type CampaignClosed = {
  campaignId: string;
  profileId: "horeca" | "beauty" | "retail";
  title: string;
  goalAmount: number;
  raisedAmount: number;
  supportersCount: number;
  status: "реализовано" | "перевыполнена" | "не хватило";
  rewards: {
    title: string;
    quantity?: number;
    deadline?: string;
    unitCost?: number;
  }[];
  closedAt: string;
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isReward(value: unknown): value is CampaignClosed["rewards"][number] {
  if (!isRecord(value) || typeof value.title !== "string") return false;

  return (
    (value.quantity === undefined || isFiniteNumber(value.quantity)) &&
    (value.deadline === undefined || typeof value.deadline === "string") &&
    (value.unitCost === undefined || isFiniteNumber(value.unitCost))
  );
}

export function isCampaignClosed(value: unknown): value is CampaignClosed {
  if (!isRecord(value)) return false;

  return (
    typeof value.campaignId === "string" &&
    (value.profileId === "horeca" || value.profileId === "beauty" || value.profileId === "retail") &&
    typeof value.title === "string" &&
    isFiniteNumber(value.goalAmount) &&
    isFiniteNumber(value.raisedAmount) &&
    isFiniteNumber(value.supportersCount) &&
    (value.status === "реализовано" || value.status === "перевыполнена" || value.status === "не хватило") &&
    Array.isArray(value.rewards) &&
    value.rewards.every(isReward) &&
    typeof value.closedAt === "string"
  );
}

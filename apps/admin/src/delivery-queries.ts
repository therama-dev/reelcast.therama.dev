import type { SocialOutcome, SocialPlatform } from "./social-types";

export type Delivery = {
  id: string;
  title: string;
  destination: string;
  eventKey: string;
  eventType: string;
  outcome?: SocialOutcome;
  status: "pending" | "sending" | "sent" | "failed";
  attempts: number;
  manualRetryCount: number;
  manualRetryAt: string | null;
  createdAt: string;
  nextAttemptAt: string;
  claimedAt: string | null;
  sentAt: string | null;
  lastError: string | null;
  articleUrl: string | null;
  postUrl: string | null;
  retryBlocked: string | null;
  version: string;
  postVerifiedAt?: string | null;
  repostOfDeliveryId?: string | null;
  repostDestinations?: SocialPlatform[];
  reposts?: { id: string; destination: SocialPlatform; status: Delivery["status"] }[];
};

export type FailedDeliveryPage = { data: Delivery[]; nextCursor: string | null };
export const failedDeliveriesKey = ["admin", "failed-deliveries"] as const;
export const deliveryQueryKey = (id: string) => ["admin", "delivery", id] as const;

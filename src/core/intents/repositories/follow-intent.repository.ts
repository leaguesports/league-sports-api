import { FollowIntent } from "../entities/follow-intent";

export interface FollowIntentRepository {
  /** Insert, or reactivate the existing (email, kind, slug) row. */
  upsert(intent: FollowIntent): Promise<FollowIntent>;
  unsubscribeAllByEmail(email: string, now?: Date): Promise<number>;
}

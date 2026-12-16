import { FollowIntent } from "../entities/follow-intent";
import { FollowIntentRepository } from "./follow-intent.repository";

const key = (intent: FollowIntent) => `${intent.email}::${intent.kind}::${intent.slug}`;

export class InMemoryFollowIntentRepository implements FollowIntentRepository {
  private readonly rows = new Map<string, FollowIntent>();

  async upsert(intent: FollowIntent): Promise<FollowIntent> {
    const existing = this.rows.get(key(intent));
    const next = existing
      ? existing.reactivate(intent.toSnapshot().sourcePage)
      : intent;
    this.rows.set(key(next), next);
    return FollowIntent.fromSnapshot(next.toSnapshot());
  }

  async unsubscribeAllByEmail(email: string, now = new Date()): Promise<number> {
    let count = 0;
    for (const [rowKey, intent] of this.rows) {
      if (intent.email !== email || !intent.isActive) continue;
      this.rows.set(rowKey, intent.unsubscribe(now));
      count += 1;
    }
    return count;
  }

  all(): FollowIntent[] {
    return [...this.rows.values()].map((row) => FollowIntent.fromSnapshot(row.toSnapshot()));
  }
}

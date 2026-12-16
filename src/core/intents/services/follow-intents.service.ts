import { FollowIntent, FollowKind } from "../entities/follow-intent";
import { FollowIntentRepository } from "../repositories/follow-intent.repository";

export type PublicFollowIntent = {
  id: string;
  kind: FollowKind;
  slug: string;
  createdAt: string;
};

/** Save a follow. Repeating it is a no-op that also undoes an unsubscribe. */
export class UpsertFollowIntent {
  constructor(private readonly repository: FollowIntentRepository) {}

  async execute(input: {
    email: unknown;
    kind: unknown;
    slug: unknown;
    sourcePage?: unknown;
  }): Promise<{ follow: PublicFollowIntent }> {
    const saved = await this.repository.upsert(FollowIntent.create(input));
    const { id, kind, slug, createdAt } = saved.toSnapshot();
    return { follow: { id, kind, slug, createdAt } };
  }
}

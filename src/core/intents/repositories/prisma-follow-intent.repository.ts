import { PrismaClient } from "../../../generated/prisma/client";
import { CoveragePersistenceError } from "../entities/coverage-persistence-error";
import { FollowIntent, normalizeFollowKind } from "../entities/follow-intent";
import { FollowIntentRepository } from "./follow-intent.repository";

type Row = {
  id: string;
  email: string;
  kind: string;
  slug: string;
  sourcePage: string | null;
  createdAt: Date;
  unsubscribedAt: Date | null;
};

function toIntent(row: Row): FollowIntent {
  return FollowIntent.fromSnapshot({
    id: row.id,
    email: row.email,
    kind: normalizeFollowKind(row.kind),
    slug: row.slug,
    sourcePage: row.sourcePage,
    createdAt: row.createdAt.toISOString(),
    unsubscribedAt: row.unsubscribedAt?.toISOString() ?? null,
  });
}

export class PrismaFollowIntentRepository implements FollowIntentRepository {
  constructor(private readonly prisma: PrismaClient) {}

  async upsert(intent: FollowIntent): Promise<FollowIntent> {
    const snapshot = intent.toSnapshot();
    try {
      const row = await this.prisma.followIntent.upsert({
        where: {
          email_kind_slug: {
            email: snapshot.email,
            kind: snapshot.kind,
            slug: snapshot.slug,
          },
        },
        create: {
          id: snapshot.id,
          email: snapshot.email,
          kind: snapshot.kind,
          slug: snapshot.slug,
          sourcePage: snapshot.sourcePage,
          createdAt: new Date(snapshot.createdAt),
        },
        update: {
          unsubscribedAt: null,
          ...(snapshot.sourcePage != null ? { sourcePage: snapshot.sourcePage } : {}),
        },
      });
      return toIntent(row);
    } catch (error) {
      throw new CoveragePersistenceError("Failed to save follow", { cause: error });
    }
  }

  async unsubscribeAllByEmail(email: string, now = new Date()): Promise<number> {
    try {
      const result = await this.prisma.followIntent.updateMany({
        where: { email, unsubscribedAt: null },
        data: { unsubscribedAt: now },
      });
      return result.count;
    } catch (error) {
      throw new CoveragePersistenceError("Failed to unsubscribe", { cause: error });
    }
  }
}

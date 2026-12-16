import { randomUUID } from "node:crypto";

import { DomainError } from "../../../lib/domain-error";
import { normalizeCoverageEmail, normalizeSourcePage } from "./coverage-intent";

export const FOLLOW_KINDS = ["sport", "series"] as const;
export type FollowKind = (typeof FOLLOW_KINDS)[number];

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SLUG_LENGTH = 96;

export function normalizeFollowKind(raw: unknown): FollowKind {
  const kind = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (kind === "sport" || kind === "series") return kind;
  throw new DomainError("kind must be sport or series");
}

/** Sport or competition slug, e.g. rugby or united-rugby-championship. */
export function normalizeFollowSlug(raw: unknown): string {
  const slug = typeof raw === "string" ? raw.trim().toLowerCase() : "";
  if (!slug || slug.length > MAX_SLUG_LENGTH || !SLUG_PATTERN.test(slug)) {
    throw new DomainError("slug is invalid");
  }
  return slug;
}

export type FollowIntentSnapshot = {
  id: string;
  email: string;
  kind: FollowKind;
  slug: string;
  sourcePage: string | null;
  createdAt: string;
  unsubscribedAt: string | null;
};

/** An email address that wants updates about a sport or a competition. */
export class FollowIntent {
  private constructor(private readonly props: FollowIntentSnapshot) {}

  static create(input: {
    email: unknown;
    kind: unknown;
    slug: unknown;
    sourcePage?: unknown;
    now?: Date;
  }): FollowIntent {
    return new FollowIntent({
      id: randomUUID(),
      email: normalizeCoverageEmail(input.email),
      kind: normalizeFollowKind(input.kind),
      slug: normalizeFollowSlug(input.slug),
      sourcePage: normalizeSourcePage(input.sourcePage),
      createdAt: (input.now ?? new Date()).toISOString(),
      unsubscribedAt: null,
    });
  }

  static fromSnapshot(snapshot: FollowIntentSnapshot): FollowIntent {
    return new FollowIntent({ ...snapshot });
  }

  get email(): string {
    return this.props.email;
  }

  get kind(): FollowKind {
    return this.props.kind;
  }

  get slug(): string {
    return this.props.slug;
  }

  get isActive(): boolean {
    return this.props.unsubscribedAt == null;
  }

  reactivate(sourcePage: string | null): FollowIntent {
    return new FollowIntent({
      ...this.props,
      sourcePage: sourcePage ?? this.props.sourcePage,
      unsubscribedAt: null,
    });
  }

  unsubscribe(now = new Date()): FollowIntent {
    if (!this.isActive) return this;
    return new FollowIntent({ ...this.props, unsubscribedAt: now.toISOString() });
  }

  toSnapshot(): FollowIntentSnapshot {
    return { ...this.props };
  }
}

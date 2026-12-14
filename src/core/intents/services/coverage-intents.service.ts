import { DomainError } from "../../../lib/domain-error";
import {
  CoverageIntent,
  normalizeCoverageEmail,
} from "../entities/coverage-intent";
import { CoverageSportValue } from "../entities/coverage-sport";
import { CoverageIntentRepository } from "../repositories/coverage-intent.repository";
import type { RoadmapEmailSender } from "../../roadmap/services/email-sender";
import {
  buildCoverageConfirmationEmail,
  buildCoverageListedEmail,
} from "./coverage-emails";

/** Builds the link an email's Unsubscribe points at, for one address. */
export type CoverageUnsubscribeUrl = (email: string) => string;

export type CoverageMailer = {
  sender: RoadmapEmailSender;
  unsubscribeUrl: CoverageUnsubscribeUrl;
};

export type PublicCoverageIntent = {
  id: string;
  sport: CoverageSportValue | null;
  city: string | null;
  sourcePage: string | null;
  createdAt: string;
};

function toPublic(intent: CoverageIntent): PublicCoverageIntent {
  const snapshot = intent.toSnapshot();
  return {
    id: snapshot.id,
    sport: snapshot.sport,
    city: snapshot.city,
    sourcePage: snapshot.sourcePage,
    createdAt: snapshot.createdAt,
  };
}

export class UpsertCoverageIntent {
  constructor(
    private readonly repository: CoverageIntentRepository,
    private readonly mailer?: CoverageMailer,
  ) {}

  async execute(input: {
    email: unknown;
    sport?: unknown;
    city?: unknown;
    sourcePage?: unknown;
  }): Promise<{ intent: PublicCoverageIntent }> {
    const created = CoverageIntent.create(input);
    const { sport, city } = created.uniquenessKey();
    const existing = await this.repository.findByEmailSportCity(
      created.email,
      sport,
      city,
    );
    const saved = await this.repository.upsert(created);
    // Confirm new and re-activated signups only, so repeat taps don't email.
    if (!existing || !existing.isActive) {
      await this.sendConfirmation(saved);
    }
    return { intent: toPublic(saved) };
  }

  private async sendConfirmation(intent: CoverageIntent): Promise<void> {
    if (!this.mailer) return;
    try {
      await this.mailer.sender.send(
        buildCoverageConfirmationEmail({
          to: intent.email,
          sport: intent.sportValue,
          city: intent.city,
          unsubscribeUrl: this.mailer.unsubscribeUrl(intent.email),
        }),
      );
    } catch (error) {
      // The signup is saved; a failed confirmation must not fail the request.
      console.error(
        "coverage confirmation email failed",
        error instanceof Error ? error.message : error,
      );
    }
  }
}

/**
 * Emails everyone waiting on a sport and/or city that venues are now listed.
 * Run by ops (site-manager, with approval) when a page fills in. `dryRun`
 * only counts who would be emailed.
 */
export class NotifyCoverageListed {
  constructor(
    private readonly repository: CoverageIntentRepository,
    private readonly mailer: CoverageMailer,
  ) {}

  async execute(input: {
    sport?: unknown;
    city?: unknown;
    url: string;
    headline?: string | null;
    dryRun?: boolean;
  }): Promise<{ matched: number; sent: number; failed: number }> {
    const probe = CoverageIntent.create({
      email: "probe@leaguesports.co.za",
      sport: input.sport,
      city: input.city,
    });
    const sport = probe.sportValue;
    const city = probe.city;
    if (!sport && !city) {
      throw new DomainError("sport or city is required");
    }
    const intents = await this.repository.listActiveMatching(sport, city);
    // One email per address, even if it signed up for "any city" and this city.
    const emails = [...new Set(intents.map((intent) => intent.email))];
    if (input.dryRun) return { matched: emails.length, sent: 0, failed: 0 };

    let sent = 0;
    let failed = 0;
    for (const email of emails) {
      try {
        await this.mailer.sender.send(
          buildCoverageListedEmail({
            to: email,
            sport,
            city,
            url: input.url,
            headline: input.headline,
            unsubscribeUrl: this.mailer.unsubscribeUrl(email),
          }),
        );
        sent += 1;
      } catch (error) {
        failed += 1;
        console.error(
          "coverage listed email failed",
          error instanceof Error ? error.message : error,
        );
      }
    }
    return { matched: emails.length, sent, failed };
  }
}

export class UnsubscribeCoverageIntents {
  constructor(private readonly repository: CoverageIntentRepository) {}

  async execute(input: { email: string }): Promise<{
    unsubscribed: true;
    count: number;
  }> {
    const email = normalizeCoverageEmail(input.email);
    const count = await this.repository.unsubscribeAllByEmail(email);
    return { unsubscribed: true, count };
  }
}

export function requireCoverageUnsubscribeEmail(
  parse: (secret: string, token: string) => string,
  secret: string,
  token: string,
): string {
  try {
    return parse(secret, token);
  } catch {
    throw new DomainError("unsubscribe token is invalid");
  }
}

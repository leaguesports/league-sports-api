import { timingSafeEqual } from "node:crypto";

import { Request, Response } from "express";
import { z } from "zod";

import { DomainError } from "../../../lib/domain-error";
import { IdentityConfig } from "../../identity/config";
import { CoveragePersistenceError } from "../entities/coverage-persistence-error";
import { CoverageRateLimitError } from "../entities/coverage-rate-limit-error";
import { CoverageRateLimiter } from "../services/rate-limiter";
import {
  NotifyCoverageListed,
  requireCoverageUnsubscribeEmail,
  UnsubscribeCoverageIntents,
  UpsertCoverageIntent,
} from "../services/coverage-intents.service";
import { parseCoverageUnsubscribeToken } from "../services/unsubscribe-token";

const createBodySchema = z.object({
  email: z.string(),
  sport: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  sourcePage: z.string().optional().nullable(),
});

const tokenBodySchema = z.object({
  token: z.string().min(1),
});

const notifyBodySchema = z.object({
  sport: z.string().optional().nullable(),
  city: z.string().optional().nullable(),
  /** A path on the site (`/watch/rugby/cape-town`) or a full URL on it. */
  url: z.string().min(1).max(500),
  headline: z.string().max(140).optional().nullable(),
  dryRun: z.boolean().optional(),
});

export const COVERAGE_NOTIFY_SECRET_HEADER = "x-coverage-notify-secret";

function secretMatches(expected: string, given: string | undefined): boolean {
  if (!given) return false;
  const a = Buffer.from(expected);
  const b = Buffer.from(given);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** Only links to our own site go out in these emails. */
export function resolveSiteUrl(frontendUrl: string, raw: string): string {
  const origin = frontendUrl.replace(/\/$/, "");
  const value = raw.trim();
  if (value.startsWith("/") && !value.startsWith("//")) return `${origin}${value}`;
  try {
    const url = new URL(value);
    if (url.origin === new URL(origin).origin) return url.toString();
  } catch {
    // fall through
  }
  throw new DomainError("url must be a page on the site");
}

export function createCoverageIntentsController(deps: {
  config: IdentityConfig;
  upsert: UpsertCoverageIntent;
  unsubscribe: UnsubscribeCoverageIntents;
  rateLimiter: CoverageRateLimiter;
  notify?: NotifyCoverageListed;
  notifySecret?: string;
}) {
  return {
    async notify(req: Request, res: Response) {
      try {
        if (!deps.notify || !deps.notifySecret) {
          return res.status(404).json({ error: "Not found" });
        }
        if (!secretMatches(deps.notifySecret, req.get(COVERAGE_NOTIFY_SECRET_HEADER))) {
          return res.status(401).json({ error: "Unauthorized" });
        }
        const body = z.parse(notifyBodySchema, req.body ?? {});
        const result = await deps.notify.execute({
          sport: body.sport,
          city: body.city,
          url: resolveSiteUrl(deps.config.FRONTEND_URL, body.url),
          headline: body.headline,
          dryRun: body.dryRun,
        });
        return res.status(200).json(result);
      } catch (error) {
        return sendCoverageError(res, error);
      }
    },
    async create(req: Request, res: Response) {
      try {
        const ip = req.ip ?? "unknown";
        if (!deps.rateLimiter.consume(ip)) {
          throw new CoverageRateLimitError();
        }
        const body = z.parse(createBodySchema, req.body ?? {});
        const result = await deps.upsert.execute({
          email: body.email,
          sport: body.sport,
          city: body.city,
          sourcePage: body.sourcePage,
        });
        return res.status(200).json(result);
      } catch (error) {
        return sendCoverageError(res, error);
      }
    },

    async unsubscribe(req: Request, res: Response) {
      try {
        const body = z.parse(tokenBodySchema, req.body ?? {});
        const email = requireCoverageUnsubscribeEmail(
          parseCoverageUnsubscribeToken,
          deps.config.JWT_SECRET,
          body.token,
        );
        const result = await deps.unsubscribe.execute({ email });
        return res.status(200).json(result);
      } catch (error) {
        return sendCoverageError(res, error);
      }
    },
  };
}

function sendCoverageError(res: Response, error: unknown) {
  if (error instanceof CoverageRateLimitError) {
    return res.status(429).json({ error: error.message });
  }

  if (error instanceof DomainError) {
    return res.status(400).json({ error: error.message });
  }

  if (error instanceof z.ZodError) {
    return res.status(400).json({ error: "Invalid coverage intent payload" });
  }

  if (error instanceof CoveragePersistenceError) {
    return res.status(503).json({ error: error.message });
  }

  console.error("coverage intent failed");
  return res.status(500).json({ error: "Internal server error" });
}

import { Request, Response } from "express";
import { z } from "zod";

import { DomainError } from "../../../lib/domain-error";
import { CoveragePersistenceError } from "../entities/coverage-persistence-error";
import { CoverageRateLimitError } from "../entities/coverage-rate-limit-error";
import { CoverageRateLimiter } from "../services/rate-limiter";
import { UpsertFollowIntent } from "../services/follow-intents.service";

const createBodySchema = z.object({
  email: z.string(),
  kind: z.string(),
  slug: z.string(),
  sourcePage: z.string().optional().nullable(),
});

export function createFollowIntentsController(deps: {
  upsert: UpsertFollowIntent;
  rateLimiter: CoverageRateLimiter;
}) {
  return {
    async create(req: Request, res: Response) {
      try {
        if (!deps.rateLimiter.consume(req.ip ?? "unknown")) {
          throw new CoverageRateLimitError();
        }
        const body = z.parse(createBodySchema, req.body ?? {});
        const result = await deps.upsert.execute(body);
        return res.status(200).json(result);
      } catch (error) {
        if (error instanceof CoverageRateLimitError) {
          return res.status(429).json({ error: error.message });
        }
        if (error instanceof DomainError) {
          return res.status(400).json({ error: error.message });
        }
        if (error instanceof z.ZodError) {
          return res.status(400).json({ error: "Invalid follow payload" });
        }
        if (error instanceof CoveragePersistenceError) {
          return res.status(503).json({ error: error.message });
        }
        console.error("follow intent failed");
        return res.status(500).json({ error: "Internal server error" });
      }
    },
  };
}

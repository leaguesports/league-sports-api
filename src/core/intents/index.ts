import { Router } from "express";

import { PrismaClient } from "../../generated/prisma/client";
import { IdentityConfig } from "../identity/config";
import { createCoverageIntentsController } from "./controllers/coverage-intents.controller";
import { createFollowIntentsController } from "./controllers/follow-intents.controller";
import { FollowIntentRepository } from "./repositories/follow-intent.repository";
import { PrismaFollowIntentRepository } from "./repositories/prisma-follow-intent.repository";
import { UpsertFollowIntent } from "./services/follow-intents.service";
import { PrismaCoverageIntentRepository } from "./repositories/prisma-coverage-intent.repository";
import { CoverageIntentRepository } from "./repositories/coverage-intent.repository";
import { createCoverageIntentsRoutes } from "./routes/coverage-intents.routes";
import {
  DEFAULT_COVERAGE_RATE_LIMITER,
  CoverageRateLimiter,
} from "./services/rate-limiter";
import {
  UnsubscribeCoverageIntents,
  UpsertCoverageIntent,
} from "./services/coverage-intents.service";

export type CreateIntentsModuleParams = {
  prisma: PrismaClient;
  config: IdentityConfig;
  coverageIntentRepository?: CoverageIntentRepository;
  coverageRateLimiter?: CoverageRateLimiter;
  followIntentRepository?: FollowIntentRepository;
};

export type IntentsModule = {
  router: Router;
  coverageIntentRepository: CoverageIntentRepository;
  followIntentRepository: FollowIntentRepository;
};

export function createIntentsModule({
  prisma,
  config,
  coverageIntentRepository: repositoryOverride,
  coverageRateLimiter: rateLimiterOverride,
  followIntentRepository: followOverride,
}: CreateIntentsModuleParams): IntentsModule {
  const coverageIntentRepository =
    repositoryOverride ?? new PrismaCoverageIntentRepository(prisma);
  const rateLimiter = rateLimiterOverride ?? DEFAULT_COVERAGE_RATE_LIMITER;
  const followIntentRepository =
    followOverride ?? new PrismaFollowIntentRepository(prisma);

  const controller = createCoverageIntentsController({
    config,
    upsert: new UpsertCoverageIntent(coverageIntentRepository),
    unsubscribe: new UnsubscribeCoverageIntents(
      coverageIntentRepository,
      followIntentRepository,
    ),
    rateLimiter,
  });

  const follows = createFollowIntentsController({
    upsert: new UpsertFollowIntent(followIntentRepository),
    rateLimiter,
  });

  return {
    router: createCoverageIntentsRoutes(controller, follows),
    coverageIntentRepository,
    followIntentRepository,
  };
}

export { createCoverageIntentsController } from "./controllers/coverage-intents.controller";
export { InMemoryCoverageIntentRepository } from "./repositories/in-memory-coverage-intent.repository";
export { PrismaCoverageIntentRepository } from "./repositories/prisma-coverage-intent.repository";
export type { CoverageIntentRepository } from "./repositories/coverage-intent.repository";
export { CoverageIntent } from "./entities/coverage-intent";
export { CoverageSport, COVERAGE_SPORTS } from "./entities/coverage-sport";
export { CoveragePersistenceError } from "./entities/coverage-persistence-error";
export { CoverageRateLimitError } from "./entities/coverage-rate-limit-error";
export { InMemoryWindowRateLimiter } from "./services/rate-limiter";
export type { CoverageRateLimiter } from "./services/rate-limiter";
export {
  signCoverageUnsubscribeToken,
  parseCoverageUnsubscribeToken,
} from "./services/unsubscribe-token";
export {
  UpsertCoverageIntent,
  UnsubscribeCoverageIntents,
} from "./services/coverage-intents.service";
export type { PublicCoverageIntent } from "./services/coverage-intents.service";
export { FollowIntent, FOLLOW_KINDS } from "./entities/follow-intent";
export type { FollowKind } from "./entities/follow-intent";
export type { FollowIntentRepository } from "./repositories/follow-intent.repository";
export { InMemoryFollowIntentRepository } from "./repositories/in-memory-follow-intent.repository";
export { PrismaFollowIntentRepository } from "./repositories/prisma-follow-intent.repository";
export { UpsertFollowIntent } from "./services/follow-intents.service";

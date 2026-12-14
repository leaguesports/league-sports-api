import { Router } from "express";

import { PrismaClient } from "../../generated/prisma/client";
import { IdentityConfig } from "../identity/config";
import { RoadmapConfig } from "../roadmap/config";
import {
  createRoadmapEmailSender,
  RoadmapEmailSender,
} from "../roadmap/services/email-sender";
import { IntentsConfig } from "./config";
import { createCoverageIntentsController } from "./controllers/coverage-intents.controller";
import { PrismaCoverageIntentRepository } from "./repositories/prisma-coverage-intent.repository";
import { CoverageIntentRepository } from "./repositories/coverage-intent.repository";
import { createCoverageIntentsRoutes } from "./routes/coverage-intents.routes";
import {
  DEFAULT_COVERAGE_RATE_LIMITER,
  CoverageRateLimiter,
} from "./services/rate-limiter";
import {
  CoverageMailer,
  NotifyCoverageListed,
  UnsubscribeCoverageIntents,
  UpsertCoverageIntent,
} from "./services/coverage-intents.service";
import { signCoverageUnsubscribeToken } from "./services/unsubscribe-token";

export type CreateIntentsModuleParams = {
  prisma: PrismaClient;
  config: IdentityConfig & Partial<RoadmapConfig> & Partial<IntentsConfig>;
  coverageIntentRepository?: CoverageIntentRepository;
  coverageRateLimiter?: CoverageRateLimiter;
  coverageEmailSender?: RoadmapEmailSender;
};

export type IntentsModule = {
  router: Router;
  coverageIntentRepository: CoverageIntentRepository;
};

export function createIntentsModule({
  prisma,
  config,
  coverageIntentRepository: repositoryOverride,
  coverageRateLimiter: rateLimiterOverride,
  coverageEmailSender: emailSenderOverride,
}: CreateIntentsModuleParams): IntentsModule {
  const coverageIntentRepository =
    repositoryOverride ?? new PrismaCoverageIntentRepository(prisma);
  const rateLimiter = rateLimiterOverride ?? DEFAULT_COVERAGE_RATE_LIMITER;

  const frontend = config.FRONTEND_URL.replace(/\/$/, "");
  const mailer: CoverageMailer = {
    sender:
      emailSenderOverride ??
      createRoadmapEmailSender({
        fromEmail: config.COVERAGE_FROM_EMAIL ?? config.ROADMAP_FROM_EMAIL,
        resendApiKey: config.RESEND_API_KEY,
        sendgridApiKey: config.SENDGRID_API_KEY,
      }),
    unsubscribeUrl: (email) =>
      `${frontend}/coverage/unsubscribe?token=${encodeURIComponent(
        signCoverageUnsubscribeToken(config.JWT_SECRET, email),
      )}`,
  };

  const controller = createCoverageIntentsController({
    config,
    upsert: new UpsertCoverageIntent(coverageIntentRepository, mailer),
    unsubscribe: new UnsubscribeCoverageIntents(coverageIntentRepository),
    rateLimiter,
    notify: new NotifyCoverageListed(coverageIntentRepository, mailer),
    notifySecret: config.COVERAGE_NOTIFY_SECRET?.trim() || undefined,
  });

  return {
    router: createCoverageIntentsRoutes(controller),
    coverageIntentRepository,
  };
}

export { createCoverageIntentsController } from "./controllers/coverage-intents.controller";
export { InMemoryCoverageIntentRepository } from "./repositories/in-memory-coverage-intent.repository";
export { PrismaCoverageIntentRepository } from "./repositories/prisma-coverage-intent.repository";
export type { CoverageIntentRepository } from "./repositories/coverage-intent.repository";
export { CoverageIntent } from "./entities/coverage-intent";
export { CoverageSport } from "./entities/coverage-sport";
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
  NotifyCoverageListed,
} from "./services/coverage-intents.service";
export type { PublicCoverageIntent } from "./services/coverage-intents.service";

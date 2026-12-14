import { z } from "zod";

export const intentsConfigSchema = z.object({
  /** Shared secret for POST /api/intents/coverage/notify. Unset disables it. */
  COVERAGE_NOTIFY_SECRET: z.string().optional(),
  /** Sender for coverage emails. Falls back to ROADMAP_FROM_EMAIL. */
  COVERAGE_FROM_EMAIL: z.string().optional(),
});

export type IntentsConfig = z.infer<typeof intentsConfigSchema>;

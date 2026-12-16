import { Router } from "express";

import { createCoverageIntentsController } from "../controllers/coverage-intents.controller";
import { createFollowIntentsController } from "../controllers/follow-intents.controller";

export function createCoverageIntentsRoutes(
  controller: ReturnType<typeof createCoverageIntentsController>,
  follows: ReturnType<typeof createFollowIntentsController>,
): Router {
  const router = Router();

  router.post("/api/intents/coverage", (req, res) => {
    void controller.create(req, res);
  });

  // Follow a sport or competition by email. The coverage unsubscribe link stops these too.
  router.post("/api/intents/follow", (req, res) => {
    void follows.create(req, res);
  });

  router.post("/api/intents/coverage/unsubscribe", (req, res) => {
    void controller.unsubscribe(req, res);
  });

  return router;
}

import http from "node:http";
import type { AddressInfo } from "node:net";

import type { Express } from "express";

import { createApp } from "../../../app";
import { Config } from "../../../config";
import { InMemoryCoverageIntentRepository } from "../repositories/in-memory-coverage-intent.repository";
import { InMemoryFollowIntentRepository } from "../repositories/in-memory-follow-intent.repository";
import { InMemoryWindowRateLimiter } from "../services/rate-limiter";
import { signCoverageUnsubscribeToken } from "../services/unsubscribe-token";

const config: Config = {
  PORT: 0,
  DATABASE_URL: "postgresql://localhost/league",
  NODE_ENV: "development",
  GOOGLE_CLIENT_ID: "id",
  GOOGLE_CLIENT_SECRET: "secret",
  GOOGLE_REDIRECT_URI: "http://localhost:3000/callback",
  JWT_SECRET: "jwt-test-secret",
  FRONTEND_URL: "http://localhost:3001",
  CORS_ORIGINS: ["http://localhost:3001"],
};

describe("follow intents HTTP", () => {
  let follows: InMemoryFollowIntentRepository;
  let app: Express;
  let server: http.Server;
  let url: string;

  beforeEach(async () => {
    follows = new InMemoryFollowIntentRepository();
    app = await createApp(config, {
      coverageIntentRepository: new InMemoryCoverageIntentRepository(),
      coverageRateLimiter: new InMemoryWindowRateLimiter(5, 60_000),
      followIntentRepository: follows,
    });
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });

  afterEach(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
    await app.locals.prisma?.$disconnect();
  });

  const post = (path: string, body: unknown) =>
    fetch(`${url}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  test("saves a follow once, hides the email, and unsubscribes with the coverage link", async () => {
    const first = await post("/api/intents/follow", {
      email: " Fan@Example.com ",
      kind: "series",
      slug: "United-Rugby-Championship",
      sourcePage: "/series/united-rugby-championship",
    });
    expect(first.status).toBe(200);
    const body = (await first.json()) as { follow: Record<string, unknown> };
    expect(body.follow).toMatchObject({ kind: "series", slug: "united-rugby-championship" });
    expect(JSON.stringify(body)).not.toContain("fan@example.com");

    const again = await post("/api/intents/follow", {
      email: "fan@example.com",
      kind: "series",
      slug: "united-rugby-championship",
    });
    expect(((await again.json()) as { follow: { id: string } }).follow.id).toBe(body.follow.id);
    expect(follows.all()).toHaveLength(1);

    await post("/api/intents/follow", { email: "fan@example.com", kind: "sport", slug: "rugby" });
    const unsub = await post("/api/intents/coverage/unsubscribe", {
      token: signCoverageUnsubscribeToken(config.JWT_SECRET, "fan@example.com"),
    });
    expect(await unsub.json()).toEqual({ unsubscribed: true, count: 2 });
    expect(follows.all().every((row) => !row.isActive)).toBe(true);
  });

  test.each([
    [{ email: "nope", kind: "sport", slug: "rugby" }, "email is invalid"],
    [{ email: "a@b.co", kind: "team", slug: "bulls" }, "kind must be sport or series"],
    [{ email: "a@b.co", kind: "sport", slug: "rug by" }, "slug is invalid"],
  ])("rejects %j", async (payload, message) => {
    const res = await post("/api/intents/follow", payload);
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: message });
  });

  test("rate limits by IP", async () => {
    const payload = { email: "a@b.co", kind: "sport", slug: "rugby" };
    for (let i = 0; i < 5; i += 1) {
      expect((await post("/api/intents/follow", payload)).status).toBe(200);
    }
    expect((await post("/api/intents/follow", payload)).status).toBe(429);
  });
});

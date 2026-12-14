import http from "node:http";
import type { AddressInfo } from "node:net";

import type { Express } from "express";

import { createApp } from "../../../app";
import { Config } from "../../../config";
import { RecordingRoadmapEmailSender } from "../../roadmap/services/email-sender";
import { InMemoryCoverageIntentRepository } from "../repositories/in-memory-coverage-intent.repository";
import { CoverageMailer, NotifyCoverageListed, UnsubscribeCoverageIntents, UpsertCoverageIntent } from "./coverage-intents.service";
import { InMemoryWindowRateLimiter } from "./rate-limiter";

function mailer(): CoverageMailer & { sender: RecordingRoadmapEmailSender } {
  return {
    sender: new RecordingRoadmapEmailSender(),
    unsubscribeUrl: (email) => `https://site.test/coverage/unsubscribe?token=${email}`,
  };
}

describe("coverage confirmation email", () => {
  test("sends once for a new signup, not on repeats, and again after unsubscribing", async () => {
    const repo = new InMemoryCoverageIntentRepository();
    const mail = mailer();
    const upsert = new UpsertCoverageIntent(repo, mail);

    await upsert.execute({ email: "fan@example.com", sport: "rugby", city: "Cape Town" });
    await upsert.execute({ email: "fan@example.com", sport: "rugby", city: "cape town" });
    expect(mail.sender.sent).toHaveLength(1);
    expect(mail.sender.sent[0].to).toBe("fan@example.com");
    expect(mail.sender.sent[0].subject).toBe("You're on the list: Rugby in Cape Town");
    expect(mail.sender.sent[0].text).toContain("https://site.test/coverage/unsubscribe");

    await new UnsubscribeCoverageIntents(repo).execute({ email: "fan@example.com" });
    await upsert.execute({ email: "fan@example.com", sport: "rugby", city: "cape town" });
    expect(mail.sender.sent).toHaveLength(2);
  });

  test("a failed send still saves the signup", async () => {
    const repo = new InMemoryCoverageIntentRepository();
    const errors = jest.spyOn(console, "error").mockImplementation(() => {});
    const upsert = new UpsertCoverageIntent(repo, {
      sender: { send: async () => { throw new Error("down"); } },
      unsubscribeUrl: () => "https://site.test/u",
    });
    await expect(upsert.execute({ email: "a@b.com", sport: "padel" })).resolves.toBeDefined();
    expect(repo.all()).toHaveLength(1);
    errors.mockRestore();
  });
});

describe("NotifyCoverageListed", () => {
  async function seeded() {
    const repo = new InMemoryCoverageIntentRepository();
    const upsert = new UpsertCoverageIntent(repo);
    await upsert.execute({ email: "exact@x.com", sport: "rugby", city: "cape town" });
    await upsert.execute({ email: "anycity@x.com", sport: "rugby" });
    await upsert.execute({ email: "anysport@x.com", city: "cape town" });
    await upsert.execute({ email: "other@x.com", sport: "rugby", city: "durban" });
    await upsert.execute({ email: "exact@x.com", sport: "rugby" });
    await upsert.execute({ email: "gone@x.com", sport: "rugby", city: "cape town" });
    await new UnsubscribeCoverageIntents(repo).execute({ email: "gone@x.com" });
    return repo;
  }

  test("emails exact and 'any' matches once each, skipping other cities and unsubscribes", async () => {
    const mail = mailer();
    const notify = new NotifyCoverageListed(await seeded(), mail);
    const result = await notify.execute({
      sport: "rugby",
      city: "Cape Town",
      url: "https://site.test/watch/rugby/cape-town",
    });
    expect(result).toEqual({ matched: 3, sent: 3, failed: 0 });
    expect(mail.sender.sent.map((m) => m.to).sort()).toEqual([
      "anycity@x.com",
      "anysport@x.com",
      "exact@x.com",
    ]);
    expect(mail.sender.sent[0].subject).toBe("Venues are now listed for Rugby in Cape Town");
    expect(mail.sender.sent[0].text).toContain("https://site.test/watch/rugby/cape-town");
  });

  test("dry run only counts", async () => {
    const mail = mailer();
    const notify = new NotifyCoverageListed(await seeded(), mail);
    const result = await notify.execute({ sport: "rugby", city: "cape town", url: "https://site.test/x", dryRun: true });
    expect(result).toEqual({ matched: 3, sent: 0, failed: 0 });
    expect(mail.sender.sent).toHaveLength(0);
  });

  test("needs a sport or a city", async () => {
    const notify = new NotifyCoverageListed(new InMemoryCoverageIntentRepository(), mailer());
    await expect(notify.execute({ url: "https://site.test/x" })).rejects.toThrow("sport or city is required");
  });
});

describe("POST /api/intents/coverage/notify", () => {
  const base: Config = {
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

  async function start(config: Config) {
    const repo = new InMemoryCoverageIntentRepository();
    const sender = new RecordingRoadmapEmailSender();
    const app: Express = await createApp(config, {
      coverageIntentRepository: repo,
      coverageRateLimiter: new InMemoryWindowRateLimiter(20, 60_000),
      coverageEmailSender: sender,
    });
    const server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const { port } = server.address() as AddressInfo;
    return {
      url: `http://127.0.0.1:${port}`,
      sender,
      close: async () => {
        await new Promise<void>((resolve) => server.close(() => resolve()));
        await app.locals.prisma?.$disconnect();
      },
    };
  }

  function post(url: string, body: unknown, secret?: string) {
    return fetch(`${url}/api/intents/coverage/notify`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(secret ? { "x-coverage-notify-secret": secret } : {}),
      },
      body: JSON.stringify(body),
    });
  }

  test("is off without a secret configured", async () => {
    const s = await start(base);
    expect((await post(s.url, { sport: "rugby", url: "/watch/rugby" }, "x")).status).toBe(404);
    await s.close();
  });

  test("checks the secret, keeps links on the site, and sends", async () => {
    const s = await start({ ...base, COVERAGE_NOTIFY_SECRET: "s3cret" });
    await fetch(`${s.url}/api/intents/coverage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: "fan@example.com", sport: "rugby", city: "Cape Town" }),
    });
    expect(s.sender.sent).toHaveLength(1);
    expect(s.sender.sent[0].text).toContain("http://localhost:3001/coverage/unsubscribe?token=");

    expect((await post(s.url, { sport: "rugby", url: "/watch/rugby" }, "wrong")).status).toBe(401);
    expect((await post(s.url, { sport: "rugby", url: "https://evil.test/x" }, "s3cret")).status).toBe(400);

    const ok = await post(s.url, { sport: "rugby", city: "cape town", url: "/watch/rugby/cape-town" }, "s3cret");
    expect(ok.status).toBe(200);
    expect(await ok.json()).toEqual({ matched: 1, sent: 1, failed: 0 });
    expect(s.sender.sent[1].text).toContain("http://localhost:3001/watch/rugby/cape-town");
    await s.close();
  });
});

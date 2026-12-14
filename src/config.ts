import dotenv from "dotenv";

import { z } from "zod";

import { identityConfigSchema } from "./core/identity/config";
import { googleOauthConfigSchema } from "./core/google-oauth/config";
import { roadmapConfigSchema } from "./core/roadmap/config";
import { intentsConfigSchema } from "./core/intents/config";
import { ablyConfigSchema } from "./infra/ably";
import { prismaConfigSchema } from "./infra/prisma";

const appConfigSchema = z.object({
  PORT: z.number().default(3000),
  CORS_ORIGINS: z.array(z.string()),
});

export const configSchema = appConfigSchema
  .extend(prismaConfigSchema.shape)
  .extend(ablyConfigSchema.shape)
  .extend(identityConfigSchema.shape)
  .extend(googleOauthConfigSchema.shape)
  .extend(roadmapConfigSchema.shape)
  .extend(intentsConfigSchema.shape);

export type Config = z.infer<typeof configSchema>;

export function normalizeOrigin(url: string): string {
  return url.trim().replace(/\/$/, "");
}

/** Include www / non-www variants so CORS matches how users reach the site. */
export function expandOriginVariants(origin: string): string[] {
  const normalized = normalizeOrigin(origin);
  const variants = new Set<string>([normalized]);

  try {
    const url = new URL(normalized);
    const host = url.hostname;

    if (host.startsWith("www.")) {
      variants.add(`${url.protocol}//${host.slice(4)}`);
    } else if (!host.includes("localhost") && !host.endsWith(".localhost")) {
      variants.add(`${url.protocol}//www.${host}`);
    }
  } catch {
    // ignore invalid URLs
  }

  return [...variants];
}

/**
 * `FRONTEND_URL` (± www) plus comma-separated `CORS_ORIGINS`.
 * HTTPS `*.vercel.app` preview hosts are allowed separately
 * (`isVercelPreviewOrigin`) and do not need to be listed here.
 */
export function getCorsOrigins(frontendUrl: string, extraOrigins: string[]): string[] {
  return [...new Set([...expandOriginVariants(frontendUrl), ...extraOrigins])];
}

/** Vercel Preview hostnames only (`https://*.vercel.app`), not `https://vercel.app`. */
export function isVercelPreviewOrigin(origin: string): boolean {
  try {
    const url = new URL(origin);
    return url.protocol === "https:" && url.hostname.endsWith(".vercel.app");
  } catch {
    return false;
  }
}

export function isAllowedCorsOrigin(
  origin: string,
  allowedOrigins: string[],
): boolean {
  return allowedOrigins.includes(origin) || isVercelPreviewOrigin(origin);
}

/**
 * Reflect an allowed origin, or `false` to skip CORS headers without throwing.
 * A thrown error in the cors callback surfaces as a browser network failure.
 */
export function corsReflectOrigin(
  requestOrigin: string | undefined,
  allowedOrigins: string[],
  fallbackOrigin: string,
): string | false {
  if (!requestOrigin) return fallbackOrigin;
  if (isAllowedCorsOrigin(requestOrigin, allowedOrigins)) return requestOrigin;
  return false;
}

export function getConfig(): Config {
  dotenv.config();

  try {
    const frontendUrl = normalizeOrigin(process.env.FRONTEND_URL ?? "");
    const extraOrigins =
      process.env.CORS_ORIGINS?.split(",")
        .map(normalizeOrigin)
        .filter(Boolean) ?? [];

    return configSchema.parse({
      PORT: process.env.PORT ? parseInt(process.env.PORT) : 3000,
      DATABASE_URL: process.env.DATABASE_URL,
      NODE_ENV: process.env.NODE_ENV || "development",
      GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID,
      GOOGLE_CLIENT_SECRET: process.env.GOOGLE_CLIENT_SECRET,
      GOOGLE_REDIRECT_URI: process.env.GOOGLE_REDIRECT_URI,
      JWT_SECRET: process.env.JWT_SECRET,
      FRONTEND_URL: frontendUrl,
      CORS_ORIGINS: getCorsOrigins(frontendUrl, extraOrigins),
      ABLY_API_KEY: process.env.ABLY_API_KEY?.trim() || undefined,
      ROADMAP_SHIP_SECRET: process.env.ROADMAP_SHIP_SECRET || undefined,
      ROADMAP_FROM_EMAIL: process.env.ROADMAP_FROM_EMAIL || undefined,
      RESEND_API_KEY: process.env.RESEND_API_KEY || undefined,
      SENDGRID_API_KEY: process.env.SENDGRID_API_KEY || undefined,
      COVERAGE_NOTIFY_SECRET: process.env.COVERAGE_NOTIFY_SECRET || undefined,
      COVERAGE_FROM_EMAIL: process.env.COVERAGE_FROM_EMAIL || undefined,
    });
  } catch (error) {
    console.error(error);
    process.exit(1);
  }
}

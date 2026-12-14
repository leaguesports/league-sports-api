import type { RoadmapEmailMessage } from "../../roadmap/services/email-sender";

/** `premier-league` → `Premier League`, `cape town` → `Cape Town`. */
export function displayName(slug: string): string {
  return slug
    .split(/[-\s]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1))
    .join(" ");
}

function topic(sport: string | null, city: string | null): string {
  if (sport && city) return `${displayName(sport)} in ${displayName(city)}`;
  if (sport) return displayName(sport);
  if (city) return `sport in ${displayName(city)}`;
  return "new venues";
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function html(paragraphs: string[], link?: { href: string; label: string }, unsubscribeUrl?: string): string {
  const body = paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join("");
  const cta = link
    ? `<p><a href="${escapeHtml(link.href)}">${escapeHtml(link.label)}</a></p>`
    : "";
  const footer = unsubscribeUrl
    ? `<p style="color:#71717a;font-size:12px">Don't want these emails? <a href="${escapeHtml(unsubscribeUrl)}">Unsubscribe</a>.</p>`
    : "";
  return `${body}${cta}${footer}`;
}

export function buildCoverageConfirmationEmail(input: {
  to: string;
  sport: string | null;
  city: string | null;
  unsubscribeUrl: string;
}): RoadmapEmailMessage {
  const what = topic(input.sport, input.city);
  const lines = [
    `Thanks, you're on the list for ${what}.`,
    "We only list venues we've checked, so it can take a little while. We'll email you as soon as there are venues to show you.",
    "League Sports",
  ];
  return {
    to: input.to,
    subject: `You're on the list: ${what}`,
    text: `${lines.join("\n\n")}\n\nUnsubscribe: ${input.unsubscribeUrl}`,
    html: html(lines, undefined, input.unsubscribeUrl),
  };
}

export function buildCoverageListedEmail(input: {
  to: string;
  sport: string | null;
  city: string | null;
  url: string;
  headline?: string | null;
  unsubscribeUrl: string;
}): RoadmapEmailMessage {
  const what = topic(input.sport, input.city);
  const headline = input.headline?.trim() || `Venues are now listed for ${what}`;
  const lines = [headline, "You asked us to let you know. Here's where to go:"];
  return {
    to: input.to,
    subject: headline,
    text: `${lines.join("\n\n")}\n\n${input.url}\n\nUnsubscribe: ${input.unsubscribeUrl}`,
    html: html(lines, { href: input.url, label: "See the venues" }, input.unsubscribeUrl),
  };
}

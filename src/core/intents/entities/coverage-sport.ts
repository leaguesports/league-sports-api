import { DomainError } from "../../../lib/domain-error";

/**
 * A sport or series slug as the site uses it in URLs, for example
 * `premier-league`, `rugby` or `padel`. Any slug is accepted so that every
 * watch and play page can collect signups, not just a fixed list.
 */
export type CoverageSportValue = string;

const SLUG_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const MAX_SPORT_LENGTH = 60;
const INVALID_SPORT = "sport must be a slug such as rugby or premier-league";

export class CoverageSport {
  private constructor(readonly value: CoverageSportValue) {}

  /** Optional sport. `null` / blank means “any sport”. */
  static from(raw: unknown): CoverageSport | null {
    if (raw == null) return null;
    if (typeof raw !== "string") throw new DomainError(INVALID_SPORT);

    const sport = raw.trim().toLowerCase().replace(/[\s_]+/g, "-");
    if (sport.length === 0) return null;
    if (sport.length > MAX_SPORT_LENGTH || !SLUG_PATTERN.test(sport)) {
      throw new DomainError(INVALID_SPORT);
    }
    return new CoverageSport(sport);
  }

  equals(other: CoverageSport): boolean {
    return this.value === other.value;
  }
}

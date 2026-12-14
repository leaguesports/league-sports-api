import { CoverageIntent } from "../entities/coverage-intent";

export interface CoverageIntentRepository {
  upsert(intent: CoverageIntent): Promise<CoverageIntent>;
  findByEmailSportCity(
    email: string,
    sport: string,
    city: string,
  ): Promise<CoverageIntent | null>;
  unsubscribeAllByEmail(email: string, now?: Date): Promise<number>;
  /**
   * Active intents that want to hear about this sport and city: the exact
   * sport or "any sport", and the exact city or "any city". `null` sport or
   * city means the caller isn't narrowing on it.
   */
  listActiveMatching(
    sport: string | null,
    city: string | null,
  ): Promise<CoverageIntent[]>;
}

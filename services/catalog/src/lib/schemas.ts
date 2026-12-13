/**
 * Validation fragments shared by catalog use-cases.
 */
import { z } from 'zod';

/** Latest plausible year for a publication or birth date. */
export const MAX_YEAR = new Date().getFullYear() + 1;

/** ISO 3166-1 alpha-2 country code, normalised to upper case. */
export const countryCode = z.string().trim().length(2).toUpperCase();

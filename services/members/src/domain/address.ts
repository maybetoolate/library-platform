/**
 * Address input validation shared by registration and profile updates.
 */
import { z } from 'zod';

export const addressInputSchema = z.object({
  line1: z.string().trim().max(300).nullish(),
  line2: z.string().trim().max(300).nullish(),
  city: z.string().trim().max(120).nullish(),
  region: z.string().trim().max(120).nullish(),
  postalCode: z.string().trim().max(20).nullish(),
  country: z.string().trim().length(2).toUpperCase().nullish(),
});

export type AddressInput = z.infer<typeof addressInputSchema>;

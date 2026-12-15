/**
 * Address input validation and persistence mapping.
 *
 * Addresses are flattened onto the member row, so both the write path (input to
 * columns) and the read path (columns to GraphQL) need the same field list. It
 * lives here to keep the six columns from drifting apart.
 */
import { countryCode } from '@lib/core';
import { z } from 'zod';
import type { MemberRow, NewMemberRow } from '../db/schema.js';

export const addressInputSchema = z.object({
  line1: z.string().trim().max(300).nullish(),
  line2: z.string().trim().max(300).nullish(),
  city: z.string().trim().max(120).nullish(),
  region: z.string().trim().max(120).nullish(),
  postalCode: z.string().trim().max(20).nullish(),
  country: countryCode.nullish(),
});

export type AddressInput = z.infer<typeof addressInputSchema>;

type AddressColumns = Pick<
  NewMemberRow,
  'addressLine1' | 'addressLine2' | 'city' | 'region' | 'postalCode' | 'country'
>;

/** Flattens an address input onto the member columns; absent fields become null. */
export function addressColumns(address: AddressInput | null | undefined): AddressColumns {
  return {
    addressLine1: address?.line1 ?? null,
    addressLine2: address?.line2 ?? null,
    city: address?.city ?? null,
    region: address?.region ?? null,
    postalCode: address?.postalCode ?? null,
    country: address?.country ?? null,
  };
}

/** Columns for a member whose address has been erased. */
export const EMPTY_ADDRESS = addressColumns(null);

export interface AddressView {
  line1: string | null;
  line2: string | null;
  city: string | null;
  region: string | null;
  postalCode: string | null;
  country: string | null;
}

/**
 * Rebuilds the GraphQL address from the member row. A member without a street
 * line has no address at all; the remaining columns are only meaningful together.
 */
export function addressFromRow(member: Pick<MemberRow, keyof AddressColumns>): AddressView | null {
  if (!member.addressLine1) return null;
  return {
    line1: member.addressLine1,
    line2: member.addressLine2,
    city: member.city,
    region: member.region,
    postalCode: member.postalCode,
    country: member.country,
  };
}

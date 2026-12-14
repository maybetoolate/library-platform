import { describe, expect, it } from 'vitest';
import { addressColumns, addressFromRow } from './address.js';

describe('address mapping', () => {
  it('flattens an input onto the member columns', () => {
    expect(
      addressColumns({
        line1: '1 Main Street',
        line2: null,
        city: 'Springfield',
        region: 'IL',
        postalCode: '62701',
        country: 'US',
      }),
    ).toEqual({
      addressLine1: '1 Main Street',
      addressLine2: null,
      city: 'Springfield',
      region: 'IL',
      postalCode: '62701',
      country: 'US',
    });
  });

  it('treats a missing address as empty columns', () => {
    const empty = {
      addressLine1: null,
      addressLine2: null,
      city: null,
      region: null,
      postalCode: null,
      country: null,
    };
    expect(addressColumns(null)).toEqual(empty);
    expect(addressColumns(undefined)).toEqual(empty);
  });

  it('rebuilds the view when a street line is present', () => {
    expect(
      addressFromRow({
        addressLine1: '1 Main Street',
        addressLine2: 'Apt 2',
        city: 'Springfield',
        region: 'IL',
        postalCode: '62701',
        country: 'US',
      }),
    ).toEqual({
      line1: '1 Main Street',
      line2: 'Apt 2',
      city: 'Springfield',
      region: 'IL',
      postalCode: '62701',
      country: 'US',
    });
  });

  it('returns no view when the street line is missing', () => {
    expect(
      addressFromRow({
        addressLine1: null,
        addressLine2: null,
        city: 'Springfield',
        region: null,
        postalCode: null,
        country: 'US',
      }),
    ).toBeNull();
  });
});

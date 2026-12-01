import { describe, expect, it } from 'vitest';
import { actionsFor, errorMessage, formatDate, formatNumber, humanize, isTimestamp, lookup } from './format';

describe('humanize', () => {
  it('turns an identifier into words', () => {
    expect(humanize('in_review')).toBe('In review');
    expect(humanize('first-name')).toBe('First name');
  });

  it('writes acronyms in capitals', () => {
    expect(humanize('customer_id')).toBe('Customer ID');
    expect(humanize('sku')).toBe('SKU');
    expect(humanize('website_url')).toBe('Website URL');
  });

  it('reads a path into a relationship as words', () => {
    expect(humanize('customer.name')).toBe('Customer name');
  });
});

describe('lookup', () => {
  const record = { number: '#1001', customer: { name: 'Ada', company: null } };

  it('reads a field', () => {
    expect(lookup(record, 'number')).toBe('#1001');
  });

  it('reads a path into a loaded relationship', () => {
    expect(lookup(record, 'customer.name')).toBe('Ada');
  });

  it('is undefined when the path leads nowhere', () => {
    expect(lookup(record, 'missing')).toBeUndefined();
    expect(lookup(record, 'customer.company.name')).toBeUndefined();
    expect(lookup(record, 'number.length.more')).toBeUndefined();
  });
});

describe('formatNumber', () => {
  const digits = (text: string) => text.replace(/\D/g, '');

  it('keeps every digit of a number too large for a double', () => {
    expect(digits(formatNumber('12345678901234567890'))).toBe('12345678901234567890');
  });

  it('keeps a decimal as written', () => {
    const formatted = formatNumber('1234.50');
    expect(digits(formatted)).toBe('123450');
    expect(formatted.endsWith('50')).toBe(true);
  });

  it('keeps the sign', () => {
    expect(formatNumber('-42')).toBe('-42');
  });

  it('leaves text that is not a number alone', () => {
    expect(formatNumber('n/a')).toBe('n/a');
    expect(formatNumber('1e9')).toBe('1e9');
  });
});

describe('formatDate', () => {
  it('reads a calendar date as that day in every time zone', () => {
    const expected = new Date(2026, 11, 2).toLocaleDateString(undefined, {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
    });
    expect(formatDate('2026-12-02')).toBe(expected);
  });

  it('returns what is not a date unchanged', () => {
    expect(formatDate('soon')).toBe('soon');
  });
});

describe('isTimestamp', () => {
  it('recognizes an instant', () => {
    expect(isTimestamp('2026-12-01T18:44:03.426409Z')).toBe(true);
    expect(isTimestamp('2026-12-01T18:44:03+02:00')).toBe(true);
  });

  it('rejects everything else', () => {
    expect(isTimestamp('2026-12-01')).toBe(false);
    expect(isTimestamp('hello')).toBe(false);
    expect(isTimestamp(1764614643)).toBe(false);
    expect(isTimestamp(null)).toBe(false);
  });
});

describe('errorMessage', () => {
  it('uses the message of an error', () => {
    expect(errorMessage(new Error('The slug has already been taken.'))).toBe('The slug has already been taken.');
  });

  it('falls back to something readable', () => {
    expect(errorMessage('boom')).toBe('Something went wrong. Please try again.');
    expect(errorMessage(new Error(''))).toBe('Something went wrong. Please try again.');
  });
});

describe('actionsFor', () => {
  const ship = { name: 'ship', label: 'Mark as shipped' };
  const refund = { name: 'refund', label: 'Refund' };

  it("keeps the actions the server offers for the record, in the resource's order", () => {
    expect(actionsFor([ship, refund], { actions: ['refund', 'ship'] })).toEqual([ship, refund]);
    expect(actionsFor([ship, refund], { actions: ['refund'] })).toEqual([refund]);
  });

  it('offers nothing when no action applies', () => {
    expect(actionsFor([ship, refund], { actions: [] })).toEqual([]);
  });
});

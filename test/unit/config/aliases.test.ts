import { describe, expect, it } from 'vitest';

import { buildAliasLookup, checkAliasConflicts } from '../../../src/config/aliases.js';
import { AppError } from '../../../src/shared/errors.js';

const PATH = '/home/test-user/lcc.json';

function conflict(aliases: { name: string; emails: string[] }[]): AppError {
  try {
    checkAliasConflicts(PATH, aliases);
  } catch (err) {
    if (err instanceof AppError) return err;
    throw err;
  }
  throw new Error('expected checkAliasConflicts to throw');
}

describe('config/aliases — checkAliasConflicts (AC-15)', () => {
  it('accepts disjoint entries', () => {
    expect(() =>
      checkAliasConflicts(PATH, [
        { name: 'Test User', emails: ['a@example.test', 'b@example.test'] },
        { name: 'Other User', emails: ['c@example.test'] },
      ]),
    ).not.toThrow();
  });

  it('accepts the same address twice in one entry', () => {
    expect(() =>
      checkAliasConflicts(PATH, [{ name: 'Test User', emails: ['a@example.test', 'A@Example.test'] }]),
    ).not.toThrow();
  });

  it('names the address, both people and both indexes', () => {
    const err = conflict([
      { name: 'Test User', emails: ['test.user@example.test'] },
      { name: 'Someone', emails: ['x@example.test'] },
      { name: 'Third', emails: ['y@example.test'] },
      { name: 'Other User', emails: ['Test.User@example.test'] },
    ]);
    expect(err.code).toBe('ALIAS_CONFLICT');
    expect(err.message).toBe(
      'alias list in "/home/test-user/lcc.json" maps "test.user@example.test" to two people: "Test User" (aliases[0]) and "Other User" (aliases[3])',
    );
  });

  it('is a conflict even when both entries have the same name', () => {
    const err = conflict([
      { name: 'Test User', emails: ['A@x.example.test'] },
      { name: 'Test User', emails: ['a@x.example.test'] },
    ]);
    expect(err.code).toBe('ALIAS_CONFLICT');
  });
});

describe('config/aliases — buildAliasLookup', () => {
  it('maps every lower-cased address to the entry key (first address), name and index', () => {
    const lookup = buildAliasLookup([
      { name: 'Test User', emails: ['Test.User@Example.test', 'tu@old.example.test'] },
      { name: 'Other User', emails: ['other@example.test'] },
    ]);
    expect(lookup.get('test.user@example.test')).toEqual({
      key: 'test.user@example.test',
      name: 'Test User',
      email: 'Test.User@Example.test',
      entryIndex: 0,
    });
    expect(lookup.get('tu@old.example.test')).toEqual({
      key: 'test.user@example.test',
      name: 'Test User',
      email: 'Test.User@Example.test',
      entryIndex: 0,
    });
    expect(lookup.get('other@example.test')?.entryIndex).toBe(1);
    expect(lookup.size).toBe(3);
  });
});

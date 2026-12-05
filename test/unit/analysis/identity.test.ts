import { describe, expect, it } from 'vitest';

import { resolveAuthors, type AliasPersonInput, type IdentityRow } from '../../../src/analysis/identity.js';

let seq = 0;
function row(p: Partial<IdentityRow> & { rawEmail: string; rawName: string }): IdentityRow {
  seq += 1;
  return {
    sha: p.sha ?? `sha${String(seq).padStart(3, '0')}`,
    rawEmail: p.rawEmail,
    rawName: p.rawName,
    mappedEmail: p.mappedEmail ?? p.rawEmail,
    mappedName: p.mappedName ?? p.rawName,
    committerDateUtc: p.committerDateUtc ?? `2024-01-${String(seq % 28 + 1).padStart(2, '0')}T00:00:00Z`,
  };
}

const NO_ALIASES: ReadonlyMap<string, AliasPersonInput> = new Map();

describe('analysis/identity — resolveAuthors', () => {
  it('keys authors by lower-cased email', () => {
    const a = row({ rawEmail: 'Bob@Example.test', rawName: 'Bob', committerDateUtc: '2024-01-01T00:00:00Z' });
    const b = row({ rawEmail: 'bob@example.test', rawName: 'Bob', committerDateUtc: '2024-01-02T00:00:00Z' });
    const res = resolveAuthors([a, b], NO_ALIASES);
    expect(res.authorOf.get(a.sha)).toBe('bob@example.test');
    expect(res.authorOf.get(b.sha)).toBe('bob@example.test');
    expect([...res.authors.keys()]).toEqual(['bob@example.test']);
  });

  it('keeps one name with two addresses as two authors', () => {
    const res = resolveAuthors(
      [row({ rawEmail: 'a@example.test', rawName: 'Test User' }), row({ rawEmail: 'b@example.test', rawName: 'Test User' })],
      NO_ALIASES,
    );
    expect(res.authors.size).toBe(2);
  });

  it('merges two addresses the mailmap maps to one person (AC-13)', () => {
    const old = row({ rawEmail: 'old@example.test', rawName: 'T U', mappedEmail: 'test.user@example.test', mappedName: 'Test User', committerDateUtc: '2020-01-01T00:00:00Z' });
    const cur = row({ rawEmail: 'test.user@example.test', rawName: 'Test User', committerDateUtc: '2021-01-01T00:00:00Z' });
    const res = resolveAuthors([old, cur], NO_ALIASES);
    expect(res.authorOf.get(old.sha)).toBe('test.user@example.test');
    expect(res.authorOf.get(cur.sha)).toBe('test.user@example.test');
    expect(res.authors.get('test.user@example.test')).toEqual({ name: 'Test User', email: 'test.user@example.test' });
    expect(res.overrides).toEqual([]);
  });

  it('prefers the mailmap name over a more recent raw name', () => {
    const mapped = row({ rawEmail: 'old@example.test', rawName: 'x', mappedEmail: 'tu@example.test', mappedName: 'Test User', committerDateUtc: '2020-01-01T00:00:00Z' });
    const recent = row({ rawEmail: 'tu@example.test', rawName: 'tu-nick', committerDateUtc: '2023-01-01T00:00:00Z' });
    const res = resolveAuthors([mapped, recent], NO_ALIASES);
    expect(res.authors.get('tu@example.test')?.name).toBe('Test User');
  });

  it('takes the name from the most recent commit when no mailmap or alias names the key', () => {
    const res = resolveAuthors(
      [
        row({ rawEmail: 'a@example.test', rawName: 'Older Name', committerDateUtc: '2020-01-01T00:00:00Z' }),
        row({ rawEmail: 'a@example.test', rawName: 'Newer Name', committerDateUtc: '2022-01-01T00:00:00Z' }),
        row({ rawEmail: 'a@example.test', rawName: 'Middle Name', committerDateUtc: '2021-01-01T00:00:00Z' }),
      ],
      NO_ALIASES,
    );
    expect(res.authors.get('a@example.test')?.name).toBe('Newer Name');
  });

  it('merges alias-listed addresses under the alias name (AC-14)', () => {
    const person: AliasPersonInput = { key: 'test.user@example.test', name: 'Test User', email: 'Test.User@example.test' };
    const aliases = new Map([
      ['test.user@example.test', person],
      ['tu@old.example.test', person],
    ]);
    const a = row({ rawEmail: 'tu@old.example.test', rawName: 'tu' });
    const b = row({ rawEmail: 'TEST.USER@example.test', rawName: 'T. User' });
    const res = resolveAuthors([a, b], aliases);
    expect(res.authorOf.get(a.sha)).toBe('test.user@example.test');
    expect(res.authorOf.get(b.sha)).toBe('test.user@example.test');
    expect(res.authors.get('test.user@example.test')).toEqual({ name: 'Test User', email: 'Test.User@example.test' });
    expect(res.overrides).toEqual([]);
  });

  it('uses the alias person for a mailmap-mapped address listed in the alias list, without an override', () => {
    const person: AliasPersonInput = { key: 'main@example.test', name: 'Main Person', email: 'main@example.test' };
    const r = row({ rawEmail: 'raw@example.test', rawName: 'r', mappedEmail: 'mapped@example.test', mappedName: 'Mapped' });
    const res = resolveAuthors([r], new Map([['mapped@example.test', person]]));
    expect(res.authorOf.get(r.sha)).toBe('main@example.test');
    expect(res.overrides).toEqual([]);
  });

  it('lets the alias list win over the mailmap and records the override once (AC-15b)', () => {
    const person: AliasPersonInput = { key: 'other.user@example.test', name: 'Other User', email: 'other.user@example.test' };
    const aliases = new Map([['shared@example.test', person]]);
    const r1 = row({ rawEmail: 'shared@example.test', rawName: 's', mappedEmail: 'test.user@example.test', mappedName: 'Test User' });
    const r2 = row({ rawEmail: 'Shared@example.test', rawName: 's', mappedEmail: 'test.user@example.test', mappedName: 'Test User' });
    const res = resolveAuthors([r1, r2], aliases);
    expect(res.authorOf.get(r1.sha)).toBe('other.user@example.test');
    expect(res.authorOf.get(r2.sha)).toBe('other.user@example.test');
    expect(res.overrides).toEqual([
      {
        email: 'shared@example.test',
        mailmap: { name: 'Test User', email: 'test.user@example.test' },
        alias: { name: 'Other User', email: 'other.user@example.test' },
      },
    ]);
  });

  it('records no override when the mailmap maps to the same person the alias names', () => {
    const person: AliasPersonInput = { key: 'test.user@example.test', name: 'Test User', email: 'test.user@example.test' };
    const r = row({ rawEmail: 'old@example.test', rawName: 'o', mappedEmail: 'Test.User@example.test', mappedName: 'Test User' });
    const res = resolveAuthors([r], new Map([['old@example.test', person]]));
    expect(res.overrides).toEqual([]);
  });

  it('records no override when the mailmap target is another address of the same alias entry (review F-03)', () => {
    // mailmap jane@old → jane@corp; alias entry [jane@new, jane@corp, jane@old]: both name Jane.
    const jane = { key: 'jane@new.example.test', name: 'Jane', email: 'jane@new.example.test' };
    const aliases = new Map(['jane@new.example.test', 'jane@corp.example.test', 'jane@old.example.test'].map((e) => [e, jane]));
    const r = row({ rawEmail: 'jane@old.example.test', rawName: 'J', mappedEmail: 'jane@corp.example.test', mappedName: 'Jane C' });
    const res = resolveAuthors([r], aliases);
    expect(res.authorOf.get(r.sha)).toBe('jane@new.example.test');
    expect(res.overrides).toEqual([]);
  });

  it('orders overrides by address', () => {
    const person: AliasPersonInput = { key: 'p@example.test', name: 'P', email: 'p@example.test' };
    const aliases = new Map([
      ['z@example.test', person],
      ['a@example.test', person],
    ]);
    const res = resolveAuthors(
      [
        row({ rawEmail: 'z@example.test', rawName: 'z', mappedEmail: 'm@example.test', mappedName: 'M' }),
        row({ rawEmail: 'a@example.test', rawName: 'a', mappedEmail: 'm@example.test', mappedName: 'M' }),
      ],
      aliases,
    );
    expect(res.overrides.map((o) => o.email)).toEqual(['a@example.test', 'z@example.test']);
  });
});

/**
 * Author identity per commit (ADR-0003; AC-13, AC-14, AC-15b). Pure: the git identity pass
 * supplies raw and mailmap-applied identities; the alias list is applied on top and wins.
 */
import type { AuthorKey, CommitSha } from '../shared/types.js';

/** One commit from the mailmap-pinned identity pass. */
export interface IdentityRow {
  readonly sha: CommitSha;
  readonly rawEmail: string;
  readonly rawName: string;
  readonly mappedEmail: string;
  readonly mappedName: string;
  /** ISO-8601 UTC committer date. */
  readonly committerDateUtc: string;
}

/** The person an alias-listed address belongs to (structurally config/aliases AliasPerson). */
export interface AliasPersonInput {
  /** Lower-cased first address of the alias entry. */
  readonly key: AuthorKey;
  readonly name: string;
  /** The entry's first address as written. */
  readonly email: string;
}

export interface Person {
  readonly name: string;
  readonly email: string;
}

/** The alias list assigned an address to a different person than the repository's mailmap. */
export interface AliasOverride {
  /** The lower-cased raw address. */
  readonly email: string;
  readonly mailmap: Person;
  readonly alias: Person;
}

export interface ResolvedAuthors {
  readonly authorOf: ReadonlyMap<CommitSha, AuthorKey>;
  readonly authors: ReadonlyMap<AuthorKey, Person>;
  /** Ordered by address. */
  readonly overrides: readonly AliasOverride[];
}

interface Candidate {
  readonly person: Person;
  /** 2 = alias list, 1 = mailmap changed the identity, 0 = raw commit identity. */
  readonly rank: number;
  readonly date: string;
  readonly sha: CommitSha;
}

/** Higher rank wins, then the more recent commit, then the smaller SHA. */
function better(a: Candidate, b: Candidate): boolean {
  if (a.rank !== b.rank) return a.rank > b.rank;
  if (a.date !== b.date) return a.date > b.date;
  return a.sha < b.sha;
}

export function resolveAuthors(
  rows: readonly IdentityRow[],
  aliases: ReadonlyMap<string, AliasPersonInput>,
): ResolvedAuthors {
  const authorOf = new Map<CommitSha, AuthorKey>();
  const chosen = new Map<AuthorKey, Candidate>();
  const overrides = new Map<string, AliasOverride>();

  for (const r of rows) {
    const raw = r.rawEmail.toLowerCase();
    const mapped = r.mappedEmail.toLowerCase();
    const aliasPerson = aliases.get(raw) ?? aliases.get(mapped);

    let key: AuthorKey;
    let candidate: Candidate;
    if (aliasPerson !== undefined) {
      key = aliasPerson.key;
      candidate = { person: { name: aliasPerson.name, email: aliasPerson.email }, rank: 2, date: r.committerDateUtc, sha: r.sha };
      // An override only when the mailmap's target is a different person: neither this alias
      // entry's key nor any other address of the same entry (review F-03).
      const samePerson = mapped === aliasPerson.key || aliases.get(mapped)?.key === aliasPerson.key;
      if (aliases.has(raw) && mapped !== raw && !samePerson && !overrides.has(raw)) {
        overrides.set(raw, {
          email: raw,
          mailmap: { name: r.mappedName, email: r.mappedEmail },
          alias: { name: aliasPerson.name, email: aliasPerson.email },
        });
      }
    } else {
      key = mapped;
      const mailmapApplied = mapped !== raw || r.mappedName !== r.rawName;
      candidate = {
        person: { name: r.mappedName, email: r.mappedEmail },
        rank: mailmapApplied ? 1 : 0,
        date: r.committerDateUtc,
        sha: r.sha,
      };
    }

    authorOf.set(r.sha, key);
    const current = chosen.get(key);
    if (current === undefined || better(candidate, current)) chosen.set(key, candidate);
  }

  const authors = new Map<AuthorKey, Person>();
  for (const [key, c] of chosen) authors.set(key, c.person);
  const sortedOverrides = [...overrides.values()].sort((a, b) => (a.email < b.email ? -1 : a.email > b.email ? 1 : 0));
  return { authorOf, authors, overrides: sortedOverrides };
}

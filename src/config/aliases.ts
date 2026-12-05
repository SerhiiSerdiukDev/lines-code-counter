/**
 * The team lead's alias list (contracts/cli.md §4.2): conflict check and the lookup the
 * analysis applies on top of the repository's mailmap.
 */
import { AppError } from '../shared/errors.js';
import { quoteForTerminal } from '../shared/quote.js';
import type { AuthorKey } from '../shared/types.js';
import type { AliasEntry } from './configFile.js';

/** The person an alias-listed address belongs to. */
export interface AliasPerson {
  /** Lower-cased first address of the entry. */
  readonly key: AuthorKey;
  readonly name: string;
  /** The entry's first address as written, shown next to the name. */
  readonly email: string;
  readonly entryIndex: number;
}

/** Lower-cased address → the person the alias list assigns it to. */
export type AliasLookup = ReadonlyMap<string, AliasPerson>;

/** Throws ALIAS_CONFLICT when one address (compared lower-cased) is listed in two entries. */
export function checkAliasConflicts(path: string, aliases: readonly AliasEntry[]): void {
  const owner = new Map<string, number>();
  aliases.forEach((entry, i) => {
    for (const email of entry.emails) {
      const lower = email.toLowerCase();
      const first = owner.get(lower);
      if (first === undefined) {
        owner.set(lower, i);
      } else if (first !== i) {
        const other = aliases[first];
        throw new AppError(
          'ALIAS_CONFLICT',
          `alias list in ${quoteForTerminal(path)} maps ${quoteForTerminal(lower)} to two people: ` +
            `${quoteForTerminal(other?.name ?? '')} (aliases[${first}]) and ${quoteForTerminal(entry.name)} (aliases[${i}])`,
        );
      }
    }
  });
}

/** Builds the lower-cased address → person lookup. Call after checkAliasConflicts. */
export function buildAliasLookup(aliases: readonly AliasEntry[]): AliasLookup {
  const lookup = new Map<string, AliasPerson>();
  aliases.forEach((entry, entryIndex) => {
    const email = entry.emails[0] ?? '';
    const person: AliasPerson = { key: email.toLowerCase(), name: entry.name, email, entryIndex };
    for (const address of entry.emails) lookup.set(address.toLowerCase(), person);
  });
  return lookup;
}

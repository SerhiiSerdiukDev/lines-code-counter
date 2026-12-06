/** Shared value types (data-model.md §Entities). Plain strings; no generated IDs. */

/** A full commit SHA as printed by git. */
export type CommitSha = string;

/** A file path relative to the repository root, `/`-separated, as git prints it. */
export type RelPath = string;

/** An author's identity: the lower-cased email after mailmap and alias list. */
export type AuthorKey = string;

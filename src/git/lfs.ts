/** Large-file-storage pointer files: probe only small blobs for the pointer header. */
import type { RelPath } from '../shared/types.js';
import { runGitBuffer, streamGit } from './run.js';
import type { GitTreeEntry } from './tree.js';

const MAX_POINTER_BYTES = 1024;
const POINTER_HEADER = Buffer.from('version https://git-lfs.github.com/spec/v1');

export async function lfsPointers(root: string, entries: readonly GitTreeEntry[]): Promise<Set<RelPath>> {
  const files = entries.filter((e) => e.mode === '100644' || e.mode === '100755');
  const pointers = new Set<RelPath>();
  if (files.length === 0) return pointers;

  const blobs = [...new Set(files.map((e) => e.blobSha))];
  const small = new Set<string>();
  await streamGit(
    ['cat-file', '--batch-check=%(objectname) %(objectsize)'],
    { cwd: root, input: `${blobs.join('\n')}\n` },
    (line) => {
      const [name = '', size = ''] = line.split(' ');
      if (Number(size) <= MAX_POINTER_BYTES && Number(size) >= POINTER_HEADER.length) small.add(name);
    },
  );
  if (small.size === 0) return pointers;

  const raw = await runGitBuffer(['cat-file', '--batch'], { cwd: root, input: `${[...small].join('\n')}\n` });
  const isPointer = new Set<string>();
  let at = 0;
  while (at < raw.length) {
    const eol = raw.indexOf(0x0a, at);
    if (eol < 0) break;
    const [name = '', , size = '0'] = raw.subarray(at, eol).toString('utf8').split(' ');
    const start = eol + 1;
    const end = start + Number(size);
    if (raw.subarray(start, start + POINTER_HEADER.length).equals(POINTER_HEADER)) isPointer.add(name);
    at = end + 1;
  }
  for (const e of files) if (isPointer.has(e.blobSha)) pointers.add(e.path);
  return pointers;
}

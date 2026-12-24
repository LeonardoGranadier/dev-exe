import type { VirtualFS } from '../fs/VirtualFS';
import { readBlob, writeObject } from './objects';
import type { TreeFiles } from './graph';

export interface MergeOutcome {
  files: TreeFiles;
  conflicts: string[];
}

function withTrailingNewline(text: string): string {
  return text === '' || text.endsWith('\n') ? text : `${text}\n`;
}

function sideText(fs: VirtualFS, gitDir: string, sha: string | undefined): string {
  return sha === undefined ? '' : readBlob(fs, gitDir, sha);
}

export function mergeFiles(
  fs: VirtualFS,
  gitDir: string,
  base: TreeFiles,
  ours: TreeFiles,
  theirs: TreeFiles,
  label: string,
): MergeOutcome {
  const paths = new Set([...Object.keys(base), ...Object.keys(ours), ...Object.keys(theirs)]);
  const files: TreeFiles = {};
  const conflicts: string[] = [];
  for (const path of [...paths].sort()) {
    const b = base[path];
    const o = ours[path];
    const t = theirs[path];
    let chosen: string | undefined;
    if (o === t) {
      chosen = o;
    } else if (b === o) {
      chosen = t;
    } else if (b === t) {
      chosen = o;
    } else {
      const content =
        '<<<<<<< HEAD\n' +
        withTrailingNewline(sideText(fs, gitDir, o)) +
        '=======\n' +
        withTrailingNewline(sideText(fs, gitDir, t)) +
        `>>>>>>> ${label}\n`;
      chosen = writeObject(fs, gitDir, { type: 'blob', content });
      conflicts.push(path);
    }
    if (chosen !== undefined) files[path] = chosen;
  }
  return { files, conflicts };
}

import { assertBranchName } from './branches';
import { GitError } from './errors';
import { isAncestor } from './graph';
import { mergeInto } from './integrate';
import { hasObject, objectsDir } from './objects';
import { remoteDirOf } from './hosts';
import {
  childPath,
  listRefs,
  readConfig,
  readHead,
  readRef,
  writeConfig,
  writeRef,
  writeText,
  type RepoContext,
} from './store';
import type { FetchResult, MergeResult, RemoteInfo } from './types';

const REMOTE_KEY = /^remote\.(.+)\.url$/;

export function remoteList(ctx: RepoContext): RemoteInfo[] {
  const remotes: RemoteInfo[] = [];
  for (const [key, value] of readConfig(ctx.fs, ctx.gitDir)) {
    const match = REMOTE_KEY.exec(key);
    if (match) remotes.push({ name: match[1], url: value });
  }
  return remotes;
}

export function addRemote(ctx: RepoContext, name: string, url: string): void {
  const config = readConfig(ctx.fs, ctx.gitDir);
  if (config.has(`remote.${name}.url`)) throw new GitError(`error: remote ${name} already exists.`);
  config.set(`remote.${name}.url`, url);
  config.set(`remote.${name}.fetch`, `+refs/heads/*:refs/remotes/${name}/*`);
  writeConfig(ctx.fs, ctx.gitDir, config);
}

function remoteGitDir(ctx: RepoContext, name: string): string {
  const url = readConfig(ctx.fs, ctx.gitDir).get(`remote.${name}.url`);
  if (url === undefined) throw new GitError(`fatal: '${name}' does not appear to be a git repository`);
  const bare = remoteDirOf(url);
  if (!ctx.fs.isFile(childPath(bare, 'HEAD')) || !ctx.fs.isDir(objectsDir(bare))) {
    throw new GitError(`fatal: '${url}' does not appear to be a git repository\nfatal: Could not read from remote repository.`);
  }
  return bare;
}

function copyObjects(ctx: RepoContext, fromGitDir: string, toGitDir: string): void {
  const source = objectsDir(fromGitDir);
  if (!ctx.fs.isDir(source)) return;
  for (const sha of ctx.fs.readdir(source)) {
    if (hasObject(ctx.fs, toGitDir, sha)) continue;
    writeText(ctx.fs, childPath(objectsDir(toGitDir), sha), ctx.fs.readFile(childPath(source, sha)));
  }
}

export function fetchRemote(ctx: RepoContext, name: string): FetchResult {
  const remoteGit = remoteGitDir(ctx, name);
  copyObjects(ctx, remoteGit, ctx.gitDir);
  const updated: FetchResult['updated'] = [];
  for (const ref of listRefs(ctx.fs, remoteGit, 'refs/heads')) {
    const local = `refs/remotes/${name}/${ref.name}`;
    const from = readRef(ctx.fs, ctx.gitDir, local);
    if (from === ref.sha) continue;
    writeRef(ctx.fs, ctx.gitDir, local, ref.sha);
    updated.push({ ref: `${name}/${ref.name}`, from, to: ref.sha });
  }
  return { updated };
}

export function pushRemote(
  ctx: RepoContext,
  name: string,
  branchArg: string | undefined,
  options: { setUpstream?: boolean; force?: boolean },
): void {
  const remoteGit = remoteGitDir(ctx, name);
  const branch = branchArg ?? readHead(ctx.fs, ctx.gitDir).branch;
  if (branch === null) throw new GitError('fatal: You are not currently on a branch.');
  assertBranchName(branch);
  const localSha = readRef(ctx.fs, ctx.gitDir, `refs/heads/${branch}`);
  if (localSha === null) throw new GitError(`error: src refspec ${branch} does not match any.`);

  copyObjects(ctx, remoteGit, ctx.gitDir);
  const remoteSha = readRef(ctx.fs, remoteGit, `refs/heads/${branch}`);
  if (
    remoteSha !== null &&
    remoteSha !== localSha &&
    !options.force &&
    !isAncestor(ctx.fs, ctx.gitDir, remoteSha, localSha)
  ) {
    throw new GitError(
      `! [rejected]        ${branch} -> ${branch} (non-fast-forward)\n` +
        `error: failed to push some refs to '${name}'\n` +
        `hint: Updates were rejected because the tip of your current branch is behind its remote counterpart.`,
    );
  }
  copyObjects(ctx, ctx.gitDir, remoteGit);
  writeRef(ctx.fs, remoteGit, `refs/heads/${branch}`, localSha);
  writeRef(ctx.fs, ctx.gitDir, `refs/remotes/${name}/${branch}`, localSha);

  if (options.setUpstream) {
    const config = readConfig(ctx.fs, ctx.gitDir);
    config.set(`branch.${branch}.remote`, name);
    config.set(`branch.${branch}.merge`, `refs/heads/${branch}`);
    writeConfig(ctx.fs, ctx.gitDir, config);
  }
}

export function pullRemote(ctx: RepoContext, remoteArg: string | undefined): MergeResult {
  const head = readHead(ctx.fs, ctx.gitDir);
  if (head.branch === null) throw new GitError('fatal: You are not currently on a branch.');
  const config = readConfig(ctx.fs, ctx.gitDir);
  const remote = remoteArg ?? config.get(`branch.${head.branch}.remote`) ?? 'origin';
  const merge = config.get(`branch.${head.branch}.merge`);
  const remoteBranch = merge?.startsWith('refs/heads/') ? merge.slice('refs/heads/'.length) : head.branch;
  fetchRemote(ctx, remote);
  if (readRef(ctx.fs, ctx.gitDir, `refs/remotes/${remote}/${remoteBranch}`) === null) {
    throw new GitError(`fatal: couldn't find remote ref ${remoteBranch}`);
  }
  return mergeInto(ctx, `${remote}/${remoteBranch}`, 'pull', false);
}

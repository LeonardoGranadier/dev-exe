import type { VirtualFS } from '../../engine/fs/VirtualFS';
import { dirname, PROJECT_DIR } from '../../engine/fs/path';
import { GitRepository } from '../../engine/git/GitRepository';
import { ensureBareRemote, openProject, projectPath, REMOTE_NAME, SERVER_REMOTE, serverRef } from './shared';

export const FEATURE_DESCONTO = 'feature/corrige-desconto';
export const FEATURE_FRETE = 'feature/frete-expresso';
export const FEATURE_CUPONS = 'feature/cupons';
export const RELEASE_BRANCH = 'release/0.9';

export const DESCONTO_SRC = projectPath('src/desconto.js');
export const DESCONTO_SPEC = projectPath('tests/desconto.spec');
export const FRETE_SRC = projectPath('src/frete.js');
export const FRETE_SPEC = projectPath('tests/frete.spec');
export const LOJA_SRC = projectPath('src/loja.js');
export const CUPONS_SRC = projectPath('src/cupons.js');
export const NOVIDADES_DOC = projectPath('docs/novidades.md');
export const RASCUNHO_DOC = projectPath('docs/rascunho.md');
export const EQUIPE_DOC = projectPath('docs/equipe.md');
export const FRETE_BASE = 'export const taxaExpressa = 20;\n';
export const FRETE_FEATURE = 'export const taxaExpressa = 25;\n';
export const FRETE_MAIN = 'export const taxaExpressa = 30;\n';
export const FRETE_SPEC_CONTENT = 'taxa expressa :: taxaExpressa === 25\n';
export const CUPONS_CONTENT = 'export const cupomMaximo = 10;\n';

export const DESCONTO_BUGGY = 'export function calcularDesconto(preco, percentual) {\n  return preco + preco * percentual / 100;\n}\n';
export const DESCONTO_FIXED = 'export function calcularDesconto(preco, percentual) {\n  return preco - preco * percentual / 100;\n}\n';
export const DESCONTO_SPEC_CONTENT =
  '# Descontos da Loja Ágil\n' +
  'desconto 10% :: calcularDesconto(100, 10) === 90\n' +
  'desconto 25% :: calcularDesconto(200, 25) === 150\n' +
  'sem desconto :: calcularDesconto(80, 0) === 80\n' +
  'desconto total :: calcularDesconto(50, 100) === 0\n';

export function writeIfMissing(fs: VirtualFS, path: string, content: string): void {
  if (fs.exists(path)) return;
  fs.mkdir(dirname(path), { recursive: true });
  fs.writeFile(path, content);
}

export function isWorkingTreeClean(repo: GitRepository): boolean {
  const status = repo.status();
  return status.staged.length === 0 && status.unstaged.length === 0 && status.untracked.length === 0;
}

export function hasCommitWithMessage(repo: GitRepository, rev: string, message: string): boolean {
  return repo.log({ rev, limit: 100 }).some((commit) => commit.message === message);
}

function writeProjectFile(fs: VirtualFS, path: string, content: string): void {
  fs.mkdir(dirname(path), { recursive: true });
  fs.writeFile(path, content);
}

export function commitOnBranch(
  fs: VirtualFS,
  branch: string,
  files: Record<string, string>,
  message: string,
  from: string = 'main',
): void {
  const repo = openProject(fs);
  if (repo === null || !isWorkingTreeClean(repo)) return;
  const exists = repo.branches().some((info) => info.name === branch);
  if (exists && hasCommitWithMessage(repo, branch, message)) return;
  const original = repo.currentBranch();
  if (original === null) return;

  if (!exists) repo.createBranch(branch, from);
  repo.switchTo(branch);
  for (const [path, content] of Object.entries(files)) writeProjectFile(fs, path, content);
  repo.add(Object.keys(files));
  repo.commit(message);
  repo.switchTo(original);
}

export function publishTeamCommit(fs: VirtualFS, files: Record<string, string>, message: string): void {
  const repo = openProject(fs);
  if (repo === null || !isWorkingTreeClean(repo)) return;
  if (hasCommitWithMessage(repo, `${REMOTE_NAME}/main`, message)) return;
  const original = repo.currentBranch();
  if (original === null) return;
  const previous = repo.resolve('main');
  commitOnBranch(fs, 'main', files, message);
  if (repo.resolve('main') === previous) return;
  repo.push(REMOTE_NAME, 'main');
  repo.switchTo('main');
  repo.reset(previous, 'hard');
  repo.switchTo(original);
}

export function ensureSpecsAndSource(fs: VirtualFS): void {
  writeIfMissing(fs, DESCONTO_SRC, DESCONTO_BUGGY);
  writeIfMissing(fs, DESCONTO_SPEC, DESCONTO_SPEC_CONTENT);
}

export function ensureRepo(fs: VirtualFS): GitRepository | null {
  const existing = openProject(fs);
  if (existing !== null) return existing;
  if (!fs.isDir(PROJECT_DIR)) return null;
  return GitRepository.init(fs, PROJECT_DIR);
}

export function commitPending(fs: VirtualFS, message: string): void {
  const repo = openProject(fs);
  if (repo === null || isWorkingTreeClean(repo)) return;
  const status = repo.status();
  const paths = [...status.untracked, ...status.unstaged.map((change) => change.path)];
  if (paths.length > 0) repo.add(paths.map(projectPath));
  if (repo.status().staged.length > 0) repo.commit(message);
}

export function ensureBranch(fs: VirtualFS, name: string, from: string): void {
  const repo = openProject(fs);
  if (repo === null) return;
  if (repo.branches().some((info) => info.name === name)) return;
  repo.createBranch(name, from);
}

export function ensureTaskBranch(fs: VirtualFS): void {
  const repo = openProject(fs);
  if (repo === null || !repo.branches().some((info) => info.name === 'main')) return;
  ensureBranch(fs, FEATURE_DESCONTO, 'main');
  if (repo.currentBranch() !== FEATURE_DESCONTO) repo.switchTo(FEATURE_DESCONTO);
}

export function ensureFixedDesconto(fs: VirtualFS): void {
  if (fs.isFile(DESCONTO_SRC) && fs.readFile(DESCONTO_SRC) === DESCONTO_BUGGY) {
    fs.writeFile(DESCONTO_SRC, DESCONTO_FIXED);
  }
}

export function switchIfClean(fs: VirtualFS, branch: string): void {
  const repo = openProject(fs);
  if (repo === null || !isWorkingTreeClean(repo)) return;
  if (repo.currentBranch() === branch) return;
  if (!repo.branches().some((info) => info.name === branch)) return;
  repo.switchTo(branch);
}

export function ensureOrigin(fs: VirtualFS): GitRepository | null {
  const repo = ensureRepo(fs);
  if (repo === null) return null;
  ensureBareRemote(fs, SERVER_REMOTE);
  if (!repo.remotes().some((remote) => remote.name === REMOTE_NAME)) {
    repo.addRemote(REMOTE_NAME, SERVER_REMOTE);
  }
  const hasMain = repo.branches().some((info) => info.name === 'main');
  if (hasMain && serverRef(fs, 'main') === '' && repo.status().staged.length === 0) {
    repo.push(REMOTE_NAME, 'main', { setUpstream: true });
  }
  return repo;
}

export function ensureFreteMerged(fs: VirtualFS): void {
  const repo = openProject(fs);
  if (repo === null || !repo.branches().some((info) => info.name === FEATURE_FRETE)) return;
  const head = repo.log({ rev: 'main', limit: 1 })[0];
  if (head === undefined || head.parents.length === 2) return;
  if (!isWorkingTreeClean(repo)) return;
  if (repo.currentBranch() !== 'main') repo.switchTo('main');
  const result = repo.merge(FEATURE_FRETE);
  if (result.kind !== 'conflict') return;
  writeProjectFile(fs, FRETE_SRC, FRETE_MAIN);
  repo.add([FRETE_SRC]);
  repo.commit('Merge da feature de frete');
}

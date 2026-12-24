export const HUB_ROOT = '/srv/github';
export const HUB_HOST = 'github.devexe.local';

const HUB_URL = new RegExp(`^https://${HUB_HOST.replace(/\./g, '\\.')}/([a-z0-9-]+)/([a-z0-9._-]+?)(?:\\.git)?/?$`);

export function hubUrl(owner: string, name: string): string {
  return `https://${HUB_HOST}/${owner}/${name}.git`;
}

export function hubRepoDir(url: string): string | null {
  const match = HUB_URL.exec(url.trim());
  return match ? `${HUB_ROOT}/${match[1]}/${match[2]}.git` : null;
}

export function remoteDirOf(url: string): string {
  return hubRepoDir(url) ?? (url.replace(/\/+$/, '') || '/');
}

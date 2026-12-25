// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { VirtualFS } from '../engine/fs/VirtualFS';
import { HOME } from '../engine/fs/path';
import { useGameStore } from './gameStore';

const store = () => useGameStore.getState();
const notas = `${HOME}/notas.txt`;

function fsNow(): VirtualFS {
  return new VirtualFS(store().worlds[store().mode].fs);
}

beforeEach(() => {
  vi.spyOn(Math, 'random').mockReturnValue(0.99);
  localStorage.clear();
  store().resetAll();
  store().mutateWorld((fs) => fs.writeFile(notas, 'oi'));
});

describe('criar pasta', () => {
  it('cria a pasta dentro do diretório', () => {
    expect(store().createFolder(HOME, 'projetos')).toBeNull();
    expect(fsNow().isDir(`${HOME}/projetos`)).toBe(true);
  });

  it('recusa nome repetido, vazio ou com barra', () => {
    expect(store().createFolder(HOME, 'notas.txt')).toBe('Já existe um item com esse nome.');
    expect(store().createFolder(HOME, '')).toBe('Nome inválido.');
    expect(store().createFolder(HOME, 'a/b')).toBe('Nome inválido.');
    expect(store().createFolder(HOME, '..')).toBe('Nome inválido.');
  });
});

describe('lixeira', () => {
  it('move o arquivo para a lixeira e tira ele do disco', () => {
    store().trashPath(notas);
    expect(fsNow().exists(notas)).toBe(false);
    const trash = store().worlds.campaign.trash ?? [];
    expect(trash).toHaveLength(1);
    expect(trash[0]).toMatchObject({ name: 'notas.txt', originalPath: notas });
  });

  it('restaura o item no caminho original com o conteúdo preservado', () => {
    store().trashPath(notas);
    const id = store().worlds.campaign.trash?.[0].id ?? '';
    store().restoreTrashItem(id);
    expect(fsNow().readFile(notas)).toBe('oi');
    expect(store().worlds.campaign.trash).toEqual([]);
  });

  it('restaura com outro nome quando o original já existe', () => {
    store().trashPath(notas);
    store().mutateWorld((fs) => fs.writeFile(notas, 'novo'));
    store().restoreTrashItem(store().worlds.campaign.trash?.[0].id ?? '');
    expect(fsNow().readFile(`${HOME}/notas-2.txt`)).toBe('oi');
    expect(fsNow().readFile(notas)).toBe('novo');
  });

  it('restaura para a pasta pessoal quando a pasta original sumiu', () => {
    store().mutateWorld((fs) => {
      fs.mkdir(`${HOME}/antiga`);
      fs.writeFile(`${HOME}/antiga/rascunho.md`, 'x');
    });
    store().trashPath(`${HOME}/antiga`);
    store().restoreTrashItem(store().worlds.campaign.trash?.[0].id ?? '');
    expect(fsNow().readFile(`${HOME}/antiga/rascunho.md`)).toBe('x');
  });

  it('envia pasta inteira para a lixeira com o conteúdo', () => {
    store().mutateWorld((fs) => {
      fs.mkdir(`${HOME}/pasta`);
      fs.writeFile(`${HOME}/pasta/a.txt`, 'a');
    });
    store().trashPath(`${HOME}/pasta`);
    expect(fsNow().exists(`${HOME}/pasta`)).toBe(false);
    expect(store().worlds.campaign.trash?.[0].node).toMatchObject({ kind: 'dir' });
  });

  it('fecha as abas de arquivos apagados', () => {
    store().openFile(notas);
    store().trashPath(notas);
    expect(store().openTabs).not.toContain(notas);
    expect(store().activeFile).toBeNull();
  });

  it('não envia a pasta pessoal nem a raiz para a lixeira', () => {
    store().trashPath(HOME);
    store().trashPath('/');
    expect(fsNow().isDir(HOME)).toBe(true);
    expect(store().worlds.campaign.trash ?? []).toEqual([]);
  });

  it('esvazia e exclui item definitivamente', () => {
    store().trashPath(notas);
    store().mutateWorld((fs) => fs.writeFile(`${HOME}/b.txt`, 'b'));
    store().trashPath(`${HOME}/b.txt`);
    const [first] = store().worlds.campaign.trash ?? [];
    store().purgeTrashItem(first.id);
    expect(store().worlds.campaign.trash).toHaveLength(1);
    store().emptyTrash();
    expect(store().worlds.campaign.trash).toEqual([]);
  });
});

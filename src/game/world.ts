import { HOME } from '../engine/fs/path';
import type { FsNode } from '../engine/fs/VirtualFS';

export function createInitialFs(): FsNode {
  return {
    kind: 'dir',
    entries: {
      home: {
        kind: 'dir',
        entries: {
          dev: {
            kind: 'dir',
            entries: {
              'boas-vindas.txt': {
                kind: 'file',
                content:
                  'Bem-vindo à Loja Ágil!\nSeu primeiro dia começa no terminal.\nDigite "help" para ver os comandos disponíveis.\n',
              },
            },
          },
        },
      },
    },
  };
}

export const INITIAL_CWD = HOME;

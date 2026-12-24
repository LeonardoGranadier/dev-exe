import { VirtualFS } from '../fs/VirtualFS';
import type { ShellSession } from '../types';

export const LOJA = '/home/dev/loja';

export interface Fixture {
  fs: VirtualFS;
  session: ShellSession;
}

export function createFixture(): Fixture {
  const fs = new VirtualFS();
  fs.mkdir(`${LOJA}/src`, { recursive: true });
  fs.mkdir(`${LOJA}/test`, { recursive: true });
  fs.mkdir(`${LOJA}/.git`, { recursive: true });
  fs.writeFile(`${LOJA}/README.md`, 'Loja do Chico\nVenda de camisetas\n');
  fs.writeFile(`${LOJA}/src/app.js`, "const loja = 1;\nconsole.log('oi');\n");
  fs.writeFile(`${LOJA}/src/carrinho.js`, 'export const total = 0;\nexport const loja = 2;\n');
  fs.writeFile(`${LOJA}/test/loja.test.js`, "test('abre', () => {});\n");
  fs.writeFile(`${LOJA}/.git/HEAD`, 'ref: refs/heads/main\n');
  fs.writeFile('/home/dev/notas.txt', 'uma\ndois\ntres\n');
  return { fs, session: { cwd: LOJA, history: [] } };
}

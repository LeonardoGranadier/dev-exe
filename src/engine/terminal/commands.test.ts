import { beforeEach, describe, expect, it, vi } from 'vitest';
import { COMMAND_HELP, createDefaultCommands } from './commands';
import { createFixture, LOJA } from './fixture';
import { Shell } from './Shell';
import type { TestReport } from '../types';

function defaultReport(): TestReport {
  return {
    total: 3,
    passed: 2,
    failed: 1,
    results: [
      { file: 'test/loja.test.js', line: 1, name: 'soma', passed: true },
      { file: 'test/loja.test.js', line: 2, name: 'carrinho', passed: true },
      { file: 'test/loja.test.js', line: 3, name: 'desconto', passed: false, error: 'esperado 10' },
    ],
    loadErrors: [],
  };
}

const state = vi.hoisted(() => ({
  report: {
    total: 0,
    passed: 0,
    failed: 0,
    results: [],
    loadErrors: [],
  } as TestReport,
}));

vi.mock('../testing/runProjectTests', () => ({
  runProjectTests: () => state.report,
}));

function setup() {
  const { fs, session } = createFixture();
  const shell = new Shell(createDefaultCommands());
  const run = (line: string) => shell.execute(line, fs, session);
  return { fs, session, run };
}

beforeEach(() => {
  state.report = defaultReport();
});

describe('ls', () => {
  it('lista em ordem alfabética sem ocultos por padrão', () => {
    expect(setup().run('ls').stdout).toBe('README.md  src  test');
  });

  it('-a inclui arquivos ocultos', () => {
    expect(setup().run('ls -a').stdout).toBe('.git  README.md  src  test');
  });

  it('-l mostra uma linha por item com tipo e tamanho', () => {
    const { run, fs } = setup();
    const output = run('ls -l').stdout.split('\n');
    expect(output).toHaveLength(3);
    expect(output[1]).toMatch(/^d +\d+ src$/);
    const size = fs.readFile(`${LOJA}/README.md`).length;
    expect(output[0]).toBe(`- ${String(size)} README.md`);
  });

  it('lista diretório com cabeçalho quando há vários caminhos', () => {
    expect(setup().run('ls src test').stdout).toBe('src:\napp.js  carrinho.js\n\ntest:\nloja.test.js');
  });

  it('lista um arquivo passado como caminho', () => {
    expect(setup().run('ls -l README.md').stdout).toMatch(/^- +\d+ README\.md$/);
  });

  it('caminho inexistente gera erro no estilo bash', () => {
    expect(setup().run('ls nada')).toEqual({
      stdout: '',
      stderr: "ls: não é possível acessar 'nada': Arquivo ou diretório inexistente",
      exitCode: 2,
    });
  });

  it('opção inválida é recusada', () => {
    expect(setup().run('ls -z').stderr).toBe("ls: opção inválida -- 'z'");
  });
});

describe('pwd e cd', () => {
  it('pwd mostra o diretório atual', () => {
    expect(setup().run('pwd').stdout).toBe(LOJA);
  });

  it('cd para alvo inexistente falha sem mudar o cwd', () => {
    const { run, session } = setup();
    expect(run('cd nada')).toEqual({ stdout: '', stderr: 'cd: nada: Arquivo ou diretório inexistente', exitCode: 1 });
    expect(session.cwd).toBe(LOJA);
  });

  it('cd para arquivo falha', () => {
    expect(setup().run('cd README.md').stderr).toBe('cd: README.md: Não é um diretório');
  });

  it('cd com argumentos demais falha', () => {
    expect(setup().run('cd src test').stderr).toBe('cd: argumentos demais');
  });

  it('cd / leva à raiz', () => {
    const { run, session } = setup();
    run('cd /');
    expect(session.cwd).toBe('/');
    expect(run('pwd').stdout).toBe('/');
  });
});

describe('mkdir e touch', () => {
  it('mkdir sem -p exige pai existente', () => {
    expect(setup().run('mkdir docs/api').stderr).toBe(
      "mkdir: não é possível criar o diretório 'docs/api': Arquivo ou diretório inexistente",
    );
  });

  it('mkdir -p cria caminho intermediário', () => {
    const { run, fs } = setup();
    expect(run('mkdir -p docs/api').exitCode).toBe(0);
    expect(fs.isDir(`${LOJA}/docs/api`)).toBe(true);
  });

  it('mkdir de diretório existente falha, mas -p não', () => {
    const { run } = setup();
    expect(run('mkdir src').stderr).toBe("mkdir: não é possível criar o diretório 'src': Arquivo existe");
    expect(run('mkdir -p src').exitCode).toBe(0);
  });

  it('mkdir -p sobre arquivo informa que não é diretório', () => {
    expect(setup().run('mkdir -p README.md/x').stderr).toBe(
      "mkdir: não é possível criar o diretório 'README.md/x': Não é um diretório",
    );
  });

  it('mkdir sem operando e com opção inválida', () => {
    const { run } = setup();
    expect(run('mkdir').stderr).toBe('mkdir: falta operando');
    expect(run('mkdir -q x').stderr).toBe("mkdir: opção inválida -- 'q'");
  });

  it('touch cria arquivos vazios e não altera existentes', () => {
    const { run, fs } = setup();
    run('touch a.txt b.txt');
    expect(fs.readFile(`${LOJA}/a.txt`)).toBe('');
    expect(fs.readFile(`${LOJA}/b.txt`)).toBe('');
    run('touch README.md');
    expect(fs.readFile(`${LOJA}/README.md`)).toBe('Loja do Chico\nVenda de camisetas\n');
  });

  it('touch em pasta inexistente falha', () => {
    expect(setup().run('touch nada/x.txt').stderr).toBe(
      "touch: não é possível tocar 'nada/x.txt': Arquivo ou diretório inexistente",
    );
  });
});

describe('cat e echo', () => {
  it('cat concatena arquivos', () => {
    expect(setup().run('cat README.md ../notas.txt').stdout).toBe('Loja do Chico\nVenda de camisetas\numa\ndois\ntres\n');
  });

  it('cat reporta diretório e arquivo ausente, mantendo o restante', () => {
    const result = setup().run('cat src nada README.md');
    expect(result.stdout).toBe('Loja do Chico\nVenda de camisetas\n');
    expect(result.stderr).toBe('cat: src: É um diretório\ncat: nada: Arquivo ou diretório inexistente');
    expect(result.exitCode).toBe(1);
  });

  it('echo junta argumentos com espaço', () => {
    expect(setup().run('echo a b c').stdout).toBe('a b c');
    expect(setup().run('echo').stdout).toBe('');
  });
});

describe('rm', () => {
  it('remove arquivo', () => {
    const { run, fs } = setup();
    expect(run('rm README.md').exitCode).toBe(0);
    expect(fs.exists(`${LOJA}/README.md`)).toBe(false);
  });

  it('diretório sem -r é recusado', () => {
    expect(setup().run('rm src')).toEqual({
      stdout: '',
      stderr: "rm: não é possível remover 'src': É um diretório",
      exitCode: 1,
    });
  });

  it('-r remove diretório com conteúdo', () => {
    const { run, fs } = setup();
    run('rm -r src');
    expect(fs.exists(`${LOJA}/src`)).toBe(false);
  });

  it('-f ignora inexistentes, sem -f reporta', () => {
    const { run } = setup();
    expect(run('rm -f nada')).toEqual({ stdout: '', stderr: '', exitCode: 0 });
    expect(run('rm nada').stderr).toBe("rm: não é possível remover 'nada': Arquivo ou diretório inexistente");
  });

  it('sem operando, opção inválida, e combinação -rf', () => {
    const { run, fs } = setup();
    expect(run('rm').stderr).toBe('rm: falta operando');
    expect(run('rm -x README.md').stderr).toBe("rm: opção inválida -- 'x'");
    expect(run('rm -rf test README.md').exitCode).toBe(0);
    expect(fs.exists(`${LOJA}/test`)).toBe(false);
    expect(fs.exists(`${LOJA}/README.md`)).toBe(false);
  });

  it('protege a raiz, o HOME e ancestrais do diretório atual', () => {
    const { run, fs } = setup();
    expect(run('rm -rf /').stderr).toBe("rm: não é possível remover '/': Operação não permitida");
    expect(run('rm -rf ~').stderr).toBe("rm: não é possível remover '~': Operação não permitida");
    expect(run('rm -r ..').stderr).toBe("rm: não é possível remover '..': Operação não permitida");
    expect(run('rm -r ../..').stderr).toBe("rm: não é possível remover '../..': Diretório em uso");
    expect(run('rm -r .').stderr).toBe("rm: não é possível remover '.': Diretório em uso");
    expect(fs.isDir(LOJA)).toBe(true);
  });
});

describe('mv', () => {
  it('renomeia arquivo', () => {
    const { run, fs } = setup();
    run('mv README.md LEIA.md');
    expect(fs.exists(`${LOJA}/README.md`)).toBe(false);
    expect(fs.readFile(`${LOJA}/LEIA.md`)).toBe('Loja do Chico\nVenda de camisetas\n');
  });

  it('move arquivo para dentro de diretório existente', () => {
    const { run, fs } = setup();
    run('mv README.md src');
    expect(fs.isFile(`${LOJA}/src/README.md`)).toBe(true);
  });

  it('renomeia diretório', () => {
    const { run, fs } = setup();
    run('mv src lib');
    expect(fs.isFile(`${LOJA}/lib/app.js`)).toBe(true);
    expect(fs.exists(`${LOJA}/src`)).toBe(false);
  });

  it('destino com pasta pai inexistente não perde o arquivo', () => {
    const { run, fs } = setup();
    expect(run('mv README.md nada/x.md').stderr).toBe(
      "mv: não é possível mover 'README.md' para 'nada/x.md': Arquivo ou diretório inexistente",
    );
    expect(fs.isFile(`${LOJA}/README.md`)).toBe(true);
  });

  it('origem inexistente, argumentos demais e movimentos inválidos', () => {
    const { run, fs } = setup();
    expect(run('mv nada x').stderr).toBe("mv: não é possível acessar 'nada': Arquivo ou diretório inexistente");
    expect(run('mv a b c').stderr).toBe('mv: argumentos demais');
    expect(run('mv src src/sub').stderr).toBe("mv: não é possível mover 'src' para dentro de si mesmo");
    expect(run('mv .. x').stderr).toBe("mv: não é possível mover '..': Diretório em uso");
    expect(run('mv src README.md').stderr).toBe(
      "mv: não é possível sobrescrever arquivo não-diretório 'README.md' com diretório 'src'",
    );
    expect(fs.isDir(`${LOJA}/src`)).toBe(true);
  });
});

describe('cp', () => {
  it('copia arquivo para novo nome e para dentro de diretório', () => {
    const { run, fs } = setup();
    expect(run('cp README.md copia.md').exitCode).toBe(0);
    expect(fs.readFile(`${LOJA}/copia.md`)).toBe(fs.readFile(`${LOJA}/README.md`));
    run('cp README.md src');
    expect(fs.isFile(`${LOJA}/src/README.md`)).toBe(true);
  });

  it('diretório sem -r é omitido com erro', () => {
    expect(setup().run('cp src backup').stderr).toBe("cp: -r não especificado; omitindo diretório 'src'");
  });

  it('-r copia diretório recursivamente e mantém o original', () => {
    const { run, fs } = setup();
    expect(run('cp -r src backup').exitCode).toBe(0);
    expect(fs.readFile(`${LOJA}/backup/app.js`)).toBe(fs.readFile(`${LOJA}/src/app.js`));
    expect(fs.isFile(`${LOJA}/backup/carrinho.js`)).toBe(true);
    expect(fs.isDir(`${LOJA}/src`)).toBe(true);
  });

  it('não copia diretório para dentro de si mesmo', () => {
    const { run, fs } = setup();
    expect(run('cp -r src src/sub').stderr).toBe("cp: não é possível copiar 'src' para dentro de si mesmo");
    expect(fs.exists(`${LOJA}/src/sub`)).toBe(false);
  });

  it('erros de origem, destino e sobrescrita', () => {
    const { run } = setup();
    expect(run('cp nada x').stderr).toBe("cp: não é possível acessar 'nada': Arquivo ou diretório inexistente");
    expect(run('cp README.md nada/x').stderr).toBe(
      "cp: não é possível criar 'nada/x': Arquivo ou diretório inexistente",
    );
    expect(run('cp -r src README.md').stderr).toBe(
      "cp: não é possível sobrescrever arquivo não-diretório 'README.md' com diretório 'src'",
    );
    expect(run('cp').stderr).toBe('cp: falta operando');
  });
});

describe('grep', () => {
  it('busca texto simples sem diferenciar maiúsculas quando -i', () => {
    const { run } = setup();
    expect(run('grep -i loja README.md').stdout).toBe('Loja do Chico');
    expect(run('grep loja README.md').stdout).toBe('');
  });

  it('prefixa o nome do arquivo quando há vários', () => {
    expect(setup().run('grep loja src/app.js src/carrinho.js').stdout).toBe(
      'src/app.js:const loja = 1;\nsrc/carrinho.js:export const loja = 2;',
    );
  });

  it('-n mostra o número da linha', () => {
    const { run } = setup();
    expect(run('grep -n loja src/carrinho.js').stdout).toBe('2:export const loja = 2;');
    expect(run('grep -in LOJA src/app.js').stdout).toBe('1:const loja = 1;');
  });

  it('sem correspondência retorna exitCode 1 sem erro', () => {
    expect(setup().run('grep nada README.md')).toEqual({ stdout: '', stderr: '', exitCode: 1 });
  });

  it('arquivo ausente, diretório, opção inválida e argumentos faltando', () => {
    const { run } = setup();
    expect(run('grep loja nada').stderr).toBe('grep: nada: Arquivo ou diretório inexistente');
    expect(run('grep loja src').stderr).toBe('grep: src: É um diretório');
    expect(run('grep -x loja README.md').stderr).toBe("grep: opção inválida -- 'x'");
    expect(run('grep loja').stderr).toBe('grep: falta arquivo');
    expect(run('grep').stderr).toBe('grep: falta padrão');
  });
});

describe('head, tail e wc', () => {
  it('head mostra as primeiras linhas, com -n para escolher a quantidade', () => {
    const { run } = setup();
    expect(run('head -n 2 ../notas.txt').stdout).toBe('uma\ndois');
    expect(run('head ../notas.txt').stdout).toBe('uma\ndois\ntres');
  });

  it('tail mostra as últimas linhas, inclusive quando pedidas mais que existem', () => {
    const { run } = setup();
    expect(run('tail -n 2 ../notas.txt').stdout).toBe('dois\ntres');
    expect(run('tail -n 5 ../notas.txt').stdout).toBe('uma\ndois\ntres');
    expect(run('tail -n 0 ../notas.txt').stdout).toBe('');
  });

  it('erros de head e tail', () => {
    const { run } = setup();
    expect(run('head -n abc ../notas.txt').stderr).toBe("head: número de linhas inválido: 'abc'");
    expect(run('head -n').stderr).toBe("head: opção requer um argumento -- 'n'");
    expect(run('head -n 1 nada').stderr).toBe('head: nada: Arquivo ou diretório inexistente');
    expect(run('tail ../notas.txt README.md').stderr).toBe('tail: apenas um arquivo por vez');
    expect(run('tail').stderr).toBe('tail: falta arquivo');
  });

  it('wc -l conta linhas no formato "<n> <arquivo>"', () => {
    const { run } = setup();
    expect(run('wc -l ../notas.txt').stdout).toBe('3 ../notas.txt');
    expect(run('wc -l README.md').stdout).toBe('2 README.md');
  });

  it('wc exige -l e um arquivo', () => {
    const { run } = setup();
    expect(run('wc README.md').stderr).toBe('wc: apenas a opção -l é suportada (use: wc -l <arquivo>)');
    expect(run('wc -l').stderr).toBe('wc: falta arquivo');
  });
});

describe('npm test', () => {
  it('lista cada teste e o resumo, com exitCode 1 quando há falhas', () => {
    expect(setup().run('npm test')).toEqual({
      stdout:
        '✔ soma\n✔ carrinho\n✘ desconto — esperado 10\nTestes: 2 aprovados, 1 falharam, 3 no total',
      stderr: '',
      exitCode: 1,
    });
  });

  it('exitCode 0 quando todos passam', () => {
    state.report = {
      total: 2,
      passed: 2,
      failed: 0,
      results: [
        { file: 'a.test.js', line: 1, name: 'um', passed: true },
        { file: 'a.test.js', line: 2, name: 'dois', passed: true },
      ],
      loadErrors: [],
    };
    const result = setup().run('npm test');
    expect(result.exitCode).toBe(0);
    expect(result.stdout).toBe('✔ um\n✔ dois\nTestes: 2 aprovados, 0 falharam, 2 no total');
  });

  it('nenhum teste encontrado não é sucesso', () => {
    state.report = { total: 0, passed: 0, failed: 0, results: [], loadErrors: [] };
    expect(setup().run('npm test').exitCode).toBe(1);
  });

  it('erros de carregamento vão para stderr', () => {
    state.report = { ...defaultReport(), loadErrors: ['test/quebrado.test.js: erro de sintaxe'] };
    expect(setup().run('npm test').stderr).toBe('test/quebrado.test.js: erro de sintaxe');
  });

  it('subcomandos diferentes de test são recusados', () => {
    const { run } = setup();
    expect(run('npm install').stderr).toBe('npm: subcomando não suportado: install (use: npm test)');
    expect(run('npm').stderr).toBe('npm: falta subcomando (use: npm test)');
  });
});

describe('sudo, clear e help', () => {
  it('sudo é um easter egg que nega permissão', () => {
    expect(setup().run('sudo rm -rf /')).toEqual({
      stdout: '',
      stderr: 'sudo: permissão negada. Você ainda não é root — ganhe experiência primeiro.',
      exitCode: 1,
    });
  });

  it('clear sinaliza limpeza da tela', () => {
    expect(setup().run('clear')).toEqual({ stdout: '', stderr: '', exitCode: 0, clear: true });
  });

  it('help sem argumento lista comandos agrupados, sem sudo', () => {
    const output = setup().run('help').stdout;
    expect(output).toContain('Sistema de arquivos:');
    expect(output).toContain('  ls ');
    expect(output).toContain('Outros:');
    expect(output).not.toContain('Git:');
    expect(output).not.toContain('sudo');
  });

  it('help <comando> mostra uso e descrição', () => {
    expect(setup().run('help ls')).toEqual({
      stdout: 'Uso: ls [-a] [-l] [caminho...]\nlista arquivos e diretórios (-a inclui ocultos, -l formato longo)',
      stderr: '',
      exitCode: 0,
    });
  });

  it('help de comando desconhecido falha', () => {
    expect(setup().run('help nada')).toEqual({ stdout: '', stderr: 'help: comando desconhecido: nada', exitCode: 1 });
  });

  it('comandos registrados depois (ex.: git) aparecem no grupo Git', () => {
    const commands = createDefaultCommands();
    commands.git = () => ({ stdout: '', stderr: '', exitCode: 0 });
    COMMAND_HELP.push({ nome: 'git', uso: 'git status', descricao: 'mostra o estado do repositório', grupo: 'Git' });
    try {
      const { fs, session } = createFixture();
      const output = new Shell(commands).execute('help', fs, session).stdout;
      expect(output).toMatch(/Git:\n {2}git +mostra o estado do repositório/);
    } finally {
      COMMAND_HELP.pop();
    }
  });
});

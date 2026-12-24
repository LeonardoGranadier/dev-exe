import { describe, expect, it, vi } from 'vitest';
import { HOME } from '../fs/path';
import { createFixture, LOJA } from './fixture';
import { createDefaultCommands } from './commands';
import { Shell } from './Shell';

vi.mock('../testing/runProjectTests', () => ({
  runProjectTests: () => ({ total: 0, passed: 0, failed: 0, results: [], loadErrors: [] }),
}));

function setup() {
  const { fs, session } = createFixture();
  const shell = new Shell(createDefaultCommands());
  const run = (line: string) => shell.execute(line, fs, session);
  return { fs, session, shell, run };
}

describe('Shell: estado persistente', () => {
  it('cd altera o cwd e os comandos seguintes respeitam o novo diretório', () => {
    const { session, run } = setup();
    run('cd src');
    expect(session.cwd).toBe(`${LOJA}/src`);
    expect(run('pwd').stdout).toBe(`${LOJA}/src`);
    expect(run('cat app.js').stdout).toContain('console.log');
  });

  it('arquivos criados persistem entre execuções', () => {
    const { run } = setup();
    run('touch novo.txt');
    expect(run('ls').stdout).toContain('novo.txt');
  });

  it('cd .., cd sem argumento e cd ~ funcionam', () => {
    const { session, run } = setup();
    run('cd ..');
    expect(session.cwd).toBe('/home/dev');
    run('cd');
    expect(session.cwd).toBe(HOME);
    run('cd ~/loja');
    expect(session.cwd).toBe(LOJA);
  });
});

describe('Shell: encadeamento', () => {
  it('; continua mesmo após falha', () => {
    const { run } = setup();
    const result = run('cat nada.txt ; echo ok');
    expect(result.stdout).toBe('ok');
    expect(result.stderr).toBe('cat: nada.txt: Arquivo ou diretório inexistente');
    expect(result.exitCode).toBe(0);
  });

  it('&& não executa o próximo quando o anterior falha', () => {
    const { run } = setup();
    expect(run('cat nada.txt && echo nao')).toEqual({
      stdout: '',
      stderr: 'cat: nada.txt: Arquivo ou diretório inexistente',
      exitCode: 1,
    });
  });

  it('&& executa o próximo quando o anterior tem sucesso', () => {
    const { run } = setup();
    expect(run('echo a && echo b')).toEqual({ stdout: 'a\nb', stderr: '', exitCode: 0 });
  });

  it('mistura de ; e && respeita a ordem', () => {
    const { run } = setup();
    expect(run('cat nada.txt; echo x && echo y').stdout).toBe('x\ny');
  });

  it('comando pulado por && preserva o exitCode anterior para o ;', () => {
    const { run } = setup();
    expect(run('cat nada.txt && echo a ; echo b').exitCode).toBe(0);
    expect(run('cat nada.txt && echo a').exitCode).toBe(1);
  });

  it('cd dentro de uma cadeia afeta os comandos seguintes', () => {
    const { run } = setup();
    expect(run('cd src && pwd').stdout).toBe(`${LOJA}/src`);
  });
});

describe('Shell: redirecionamento', () => {
  it('> cria e sobrescreve o arquivo', () => {
    const { fs, run } = setup();
    expect(run('echo oi > saida.txt')).toEqual({ stdout: '', stderr: '', exitCode: 0 });
    expect(fs.readFile(`${LOJA}/saida.txt`)).toBe('oi\n');
    run('echo novo > saida.txt');
    expect(fs.readFile(`${LOJA}/saida.txt`)).toBe('novo\n');
  });

  it('>> acrescenta ao arquivo', () => {
    const { run } = setup();
    run('echo a > s.txt');
    run('echo b >> s.txt');
    expect(run('cat s.txt').stdout).toBe('a\nb\n');
  });

  it('erro quando o diretório pai não existe, sem criar arquivo', () => {
    const { fs, run } = setup();
    expect(run('echo x > nada/arq.txt')).toEqual({
      stdout: '',
      stderr: 'nada/arq.txt: Arquivo ou diretório inexistente',
      exitCode: 1,
    });
    expect(fs.exists(`${LOJA}/nada`)).toBe(false);
  });

  it('erro quando o alvo é um diretório', () => {
    const { run } = setup();
    expect(run('echo x > src').stderr).toBe('src: É um diretório');
  });

  it('> dentro de aspas é texto, não redirecionamento', () => {
    const { fs, run } = setup();
    expect(run('echo "x > y"').stdout).toBe('x > y');
    expect(fs.exists(`${LOJA}/y`)).toBe(false);
  });

  it('redirecionamento respeita o cwd atual', () => {
    const { fs, run } = setup();
    run('cd src && echo ola > nota.txt');
    expect(fs.readFile(`${LOJA}/src/nota.txt`)).toBe('ola\n');
  });
});

describe('Shell: aspas e escapes', () => {
  it('aspas duplas preservam espaços', () => {
    expect(setup().run('echo "a   b"').stdout).toBe('a   b');
  });

  it('aspas simples preservam espaços', () => {
    expect(setup().run("echo 'um dois'").stdout).toBe('um dois');
  });

  it('barra invertida escapa espaço', () => {
    expect(setup().run('echo a\\ b').stdout).toBe('a b');
  });

  it('aspas em nome de arquivo', () => {
    expect(setup().run('cat "README.md"').stdout).toBe('Loja do Chico\nVenda de camisetas\n');
  });

  it('aspas não fechadas geram erro de sintaxe', () => {
    expect(setup().run('echo "aspas')).toEqual({
      stdout: '',
      stderr: 'erro de sintaxe: aspas não fechadas',
      exitCode: 2,
    });
  });
});

describe('Shell: erros', () => {
  it('comando desconhecido retorna 127', () => {
    expect(setup().run('foo')).toEqual({ stdout: '', stderr: 'comando não encontrado: foo', exitCode: 127 });
  });

  it('nomes herdados do prototipo não são comandos', () => {
    expect(setup().run('constructor').exitCode).toBe(127);
  });

  it('linha vazia ou só com espaços retorna sucesso sem efeito', () => {
    const { run, session } = setup();
    expect(run('')).toEqual({ stdout: '', stderr: '', exitCode: 0 });
    expect(run('   ').exitCode).toBe(0);
    expect(session.history).toEqual([]);
  });

  it('pipes são recusados com mensagem clara', () => {
    expect(setup().run('ls | wc -l').stderr).toBe('pipes ainda não suportados');
  });

  it('argumentos obrigatórios ausentes geram erro no estilo bash', () => {
    const { run } = setup();
    expect(run('mkdir').stderr).toBe('mkdir: falta operando');
    expect(run('touch').stderr).toBe('touch: falta operando');
    expect(run('cat').stderr).toBe('cat: falta operando');
    expect(run('rm').stderr).toBe('rm: falta operando');
    expect(run('mv a').stderr).toBe("mv: falta operando de destino após 'a'");
    expect(run('grep termo').stderr).toBe('grep: falta arquivo');
    expect(run('head').stderr).toBe('head: falta arquivo');
  });
});

describe('Shell: autocomplete', () => {
  it('completa nomes de comandos na primeira palavra', () => {
    const { shell, fs, session } = setup();
    expect(shell.complete('c', fs, session)).toEqual(['cat', 'cd', 'clear', 'code', 'cp']);
    expect(shell.complete('ca', fs, session)).toEqual(['cat']);
  });

  it('completa comando após ; e &&', () => {
    const { shell, fs, session } = setup();
    expect(shell.complete('echo x && c', fs, session)).toEqual(['cat', 'cd', 'clear', 'code', 'cp']);
    expect(shell.complete('ls; he', fs, session)).toEqual(['head', 'help']);
  });

  it('retorna lista sem duplicatas e ordenada', () => {
    const { shell, fs, session } = setup();
    const names = shell.complete('', fs, session);
    expect(new Set(names).size).toBe(names.length);
    expect(names).toEqual([...names].sort());
  });

  it('completa arquivos e pastas do cwd com "/" nas pastas, sem ocultos', () => {
    const { shell, fs, session } = setup();
    expect(shell.complete('cat ', fs, session)).toEqual(['README.md', 'src/', 'test/']);
    expect(shell.complete('cat R', fs, session)).toEqual(['README.md']);
    expect(shell.complete('cat .', fs, session)).toEqual(['.git/']);
  });

  it('completa dentro do diretório indicado no prefixo', () => {
    const { shell, fs, session } = setup();
    expect(shell.complete('cat src/', fs, session)).toEqual(['src/app.js', 'src/carrinho.js']);
    expect(shell.complete('cat src/ca', fs, session)).toEqual(['src/carrinho.js']);
    expect(shell.complete('cat ../', fs, session)).toEqual(['../loja/', '../notas.txt']);
  });

  it('retorna vazio quando não há correspondência', () => {
    const { shell, fs, session } = setup();
    expect(shell.complete('ls nada', fs, session)).toEqual([]);
    expect(shell.complete('zzz', fs, session)).toEqual([]);
  });
});

describe('Shell: prompt', () => {
  it('mostra cwd com ~ e a branch entre parênteses', () => {
    const { shell, session } = setup();
    expect(shell.prompt(session, 'main')).toBe('dev@devexe:~/loja (main)$ ');
  });

  it('omite a branch quando é null', () => {
    const { shell, session } = setup();
    expect(shell.prompt(session, null)).toBe('dev@devexe:~/loja$ ');
  });

  it('usa ~ para HOME e caminho absoluto fora dele', () => {
    const { shell, session } = setup();
    session.cwd = HOME;
    expect(shell.prompt(session, null)).toBe('dev@devexe:~$ ');
    session.cwd = '/srv';
    expect(shell.prompt(session, null)).toBe('dev@devexe:/srv$ ');
  });
});

describe('Shell: history', () => {
  it('registra linhas não vazias na ordem de execução', () => {
    const { run, session } = setup();
    run('');
    run('pwd');
    run('   ');
    run('echo x');
    expect(session.history).toEqual(['pwd', 'echo x']);
  });

  it('history lista as linhas numeradas, incluindo a própria chamada', () => {
    const { run } = setup();
    run('pwd');
    run('echo x');
    expect(run('history').stdout).toBe('1  pwd\n2  echo x\n3  history');
  });
});

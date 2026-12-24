import { describe, expect, it } from 'vitest';
import { LangError, callFunction, evaluateExpression, loadModule } from './index';

function load(code: string, name = 'src/main.js') {
  const mod = loadModule([{ name, code }]);
  expect(mod.errors).toEqual([]);
  return mod;
}

function evalIn(code: string, expression: string) {
  return evaluateExpression(expression, load(code).scope);
}

function errorOf(run: () => unknown): LangError {
  try {
    run();
  } catch (error) {
    if (error instanceof LangError) return error;
    throw error;
  }
  throw new Error('nenhum erro foi lançado');
}

describe('operadores e expressões', () => {
  it('respeita precedência e parênteses', () => {
    expect(evalIn('', '2 + 3 * 4')).toBe(14);
    expect(evalIn('', '(2 + 3) * 4')).toBe(20);
    expect(evalIn('', '10 - 4 - 3')).toBe(3);
    expect(evalIn('', '10 % 4')).toBe(2);
    expect(evalIn('', '7 / 2')).toBe(3.5);
    expect(evalIn('', '-3 + 5')).toBe(2);
    expect(evalIn('', '0.5 * 4')).toBe(2);
  });

  it('compara com semântica de JS', () => {
    expect(evalIn('', '1 == "1"')).toBe(true);
    expect(evalIn('', '1 === "1"')).toBe(false);
    expect(evalIn('', '1 != "2"')).toBe(true);
    expect(evalIn('', 'null == undefined')).toBe(true);
    expect(evalIn('', 'null === undefined')).toBe(false);
    expect(evalIn('', '(0 / 0) === (0 / 0)')).toBe(false);
    expect(evalIn('', '2 <= 2 && 3 > 1')).toBe(true);
    expect(evalIn('', '"abc" < "abd"')).toBe(true);
  });

  it('suporta ternário e operadores lógicos retornando o valor', () => {
    expect(evalIn('', '1 > 2 ? "a" : "b"')).toBe('b');
    expect(evalIn('', 'null || "padrão"')).toBe('padrão');
    expect(evalIn('', '0 && "x"')).toBe(0);
    expect(evalIn('', '!0')).toBe(true);
  });

  it('lê literais de número decimal, booleanos e null', () => {
    expect(evalIn('', '1.5 * 2')).toBe(3);
    expect(evalIn('', 'true && !false')).toBe(true);
    expect(evalIn('', 'null')).toBeNull();
    expect(evalIn('', 'undefined')).toBeUndefined();
  });

  it('avalia o exemplo do desconto', () => {
    const code = 'function calcularDesconto(preco, percentual) { return preco - preco * percentual / 100; }';
    expect(evalIn(code, 'calcularDesconto(100, 10) === 90')).toBe(true);
  });
});

describe('funções e controle de fluxo', () => {
  it('executa recursão (fatorial)', () => {
    const code = 'function fat(n) { if (n <= 1) { return 1; } return n * fat(n - 1); }';
    expect(evalIn(code, 'fat(5)')).toBe(120);
  });

  it('executa if / else if / else', () => {
    const code = `
      function sinal(n) {
        if (n > 0) return 'pos';
        else if (n < 0) return 'neg';
        else return 'zero';
      }`;
    expect(evalIn(code, 'sinal(3)')).toBe('pos');
    expect(evalIn(code, 'sinal(-3)')).toBe('neg');
    expect(evalIn(code, 'sinal(0)')).toBe('zero');
  });

  it('executa for com let, update ++ e atribuição composta', () => {
    const code = `
      function soma(n) {
        let total = 0;
        for (let i = 1; i <= n; i++) { total += i; }
        return total;
      }`;
    expect(evalIn(code, 'soma(10)')).toBe(55);
  });

  it('executa while com contador e -= / *= / /=', () => {
    const code = `
      function contar() {
        let i = 0;
        let n = 0;
        while (i < 5) { i++; n = n + 2; }
        n -= 1;
        n *= 2;
        n /= 3;
        return n;
      }`;
    expect(evalIn(code, 'contar()')).toBe(6);
  });

  it('retorna undefined quando a função não tem return', () => {
    expect(evalIn('function f() { let x = 1; }', 'f()')).toBeUndefined();
  });

  it('aceita import, export e comentários de bloco e de linha', () => {
    const code = [
      "import { util } from './util';",
      '// comentário de linha',
      '/* comentário',
      '   de bloco */',
      'export function f() { return 1; }',
    ].join('\n');
    expect(evalIn(code, 'f()')).toBe(1);
  });
});

describe('arrays e strings', () => {
  it('indexa, atribui e lê length de arrays', () => {
    const code = 'function f() { const a = [1, 2, 3]; a[1] = 9; return a; }';
    expect(evalIn(code, 'f()')).toEqual([1, 9, 3]);
    expect(evalIn(code, 'f()[1]')).toBe(9);
    expect(evalIn(code, 'f().length')).toBe(3);
    expect(evalIn('', '[].length')).toBe(0);
  });

  it('expande array ao atribuir além do tamanho', () => {
    const code = "function g() { const a = []; a[2] = 'x'; return a; }";
    expect(evalIn(code, 'g()')).toEqual([undefined, undefined, 'x']);
  });

  it('concatena strings com + como em JS', () => {
    expect(evalIn('', "'a' + 1")).toBe('a1');
    expect(evalIn('', '1 + 2 + "a"')).toBe('3a');
    expect(evalIn('', '"x" + "y" + true')).toBe('xytrue');
  });

  it('lê length e índice de strings e aceita escapes', () => {
    expect(evalIn('', '"abc".length')).toBe(3);
    expect(evalIn('', "'abc'[1]")).toBe('b');
    expect(evalIn('', "'it\\'s'")).toBe("it's");
    expect(evalIn('', "'a\\nb'")).toBe('a\nb');
  });
});

describe('erros', () => {
  it('ReferenceError para identificador inexistente, com linha', () => {
    const error = errorOf(() => evalIn('', 'naoExiste + 1'));
    expect(error.kind).toBe('ReferenceError');
    expect(error.message).toBe('naoExiste is not defined');
  });

  it('ReferenceError dentro de função aponta a linha', () => {
    const mod = load('function f() {\n  return x;\n}');
    const error = errorOf(() => callFunction(mod.scope, 'f', []));
    expect(error.kind).toBe('ReferenceError');
    expect(error.message).toBe('x is not defined');
    expect(error.line).toBe(2);
  });

  it('TypeError ao chamar algo que não é função, com linha', () => {
    const mod = load('function f() {\n  const n = 5;\n  return n();\n}');
    const error = errorOf(() => callFunction(mod.scope, 'f', []));
    expect(error.kind).toBe('TypeError');
    expect(error.message).toBe('n is not a function');
    expect(error.line).toBe(3);
  });

  it('TypeError para função inexistente em membro', () => {
    const error = errorOf(() => evalIn('', 'Math.foo()'));
    expect(error.kind).toBe('TypeError');
    expect(error.message).toBe('Math.foo is not a function');
  });

  it('TypeError ao reatribuir const', () => {
    const mod = load('function f() {\n const a = 1;\n a = 2;\n}');
    const error = errorOf(() => callFunction(mod.scope, 'f', []));
    expect(error.kind).toBe('TypeError');
    expect(error.message).toBe('Assignment to constant variable.');
    expect(error.line).toBe(3);
  });

  it('TypeError ao ler propriedade de undefined', () => {
    const error = errorOf(() => evalIn('function f() { return undefined; }', 'f().length'));
    expect(error.kind).toBe('TypeError');
    expect(error.message).toBe("Cannot read properties of undefined (reading 'length')");
  });

  it('SyntaxError de carga aponta arquivo e linha', () => {
    const mod = loadModule([{ name: 'src/main.js', code: 'function f() {\n  return (1 + ;\n}' }]);
    expect(mod.errors).toHaveLength(1);
    expect(mod.errors[0].file).toBe('src/main.js');
    expect(mod.errors[0].message).toBe("SyntaxError: token inesperado ';' (linha 2)");
  });

  it('SyntaxError para string não fechada', () => {
    const mod = loadModule([{ name: 'src/main.js', code: "const s = 'abc;\n" }]);
    expect(mod.errors[0].message).toBe('SyntaxError: string não fechada antes do fim da linha (linha 1)');
  });

  it('SyntaxError para redeclaração de const no mesmo escopo', () => {
    const mod = loadModule([{ name: 'src/main.js', code: 'const a = 1;\nconst a = 2;' }]);
    expect(mod.errors[0].message).toBe("SyntaxError: Identifier 'a' has already been declared (linha 2)");
  });

  it('erro de execução de topo é reportado como erro de carga', () => {
    const mod = loadModule([{ name: 'src/main.js', code: 'const x = nope;' }]);
    expect(mod.errors[0].message).toBe('ReferenceError: nope is not defined (linha 1)');
  });

  it('erro de sintaxe em um arquivo não impede carregar os outros', () => {
    const mod = loadModule([
      { name: 'src/a.js', code: 'function ok() { return 1; }' },
      { name: 'src/b.js', code: 'function bad( {' },
    ]);
    expect(mod.errors.map((e) => e.file)).toEqual(['src/b.js']);
    expect(callFunction(mod.scope, 'ok', [])).toBe(1);
  });
});

describe('limites de execução', () => {
  it('bloqueia loop infinito pelo orçamento de passos', () => {
    const mod = load('function travar() { while (true) { } }');
    const error = errorOf(() => callFunction(mod.scope, 'travar', []));
    expect(error.message).toBe('Tempo limite de execução excedido (loop infinito?)');
  });

  it('bloqueia for sem fim', () => {
    const mod = load('function travar() { for (;;) { } }');
    expect(() => callFunction(mod.scope, 'travar', [])).toThrow(/Tempo limite/);
  });

  it('limita a profundidade de recursão', () => {
    const mod = load('function r(n) { return r(n + 1); }');
    const error = errorOf(() => callFunction(mod.scope, 'r', [0]));
    expect(error.kind).toBe('RangeError');
    expect(error.message).toBe('Maximum call stack size exceeded');
  });

  it('o orçamento é reiniciado a cada execução', () => {
    const mod = load('function somar(a, b) { return a + b; }');
    for (let i = 0; i < 3; i++) {
      expect(callFunction(mod.scope, 'somar', [i, 1])).toBe(i + 1);
    }
  });
});

describe('builtins e console', () => {
  it('expõe a whitelist de Math', () => {
    expect(evalIn('', 'Math.round(2.5)')).toBe(3);
    expect(evalIn('', 'Math.floor(-1.5)')).toBe(-2);
    expect(evalIn('', 'Math.ceil(1.2)')).toBe(2);
    expect(evalIn('', 'Math.max(1, 7, 3)')).toBe(7);
    expect(evalIn('', 'Math.min(4, 2)')).toBe(2);
    expect(evalIn('', 'Math.abs(-3)')).toBe(3);
    expect(evalIn('', 'Math.sqrt(16)')).toBe(4);
    expect(evalIn('', 'Math.pow(2, 10)')).toBe(1024);
    expect(evalIn('', 'Math.PI')).toBeCloseTo(Math.PI);
  });

  it('converte tipos com Number, String, Boolean, parseInt, parseFloat e isNaN', () => {
    expect(evalIn('', "Number('42')")).toBe(42);
    expect(evalIn('', 'String(12)')).toBe('12');
    expect(evalIn('', 'Boolean(0)')).toBe(false);
    expect(evalIn('', "parseInt('42px')")).toBe(42);
    expect(evalIn('', "parseFloat('3.5kg')")).toBe(3.5);
    expect(evalIn('', "isNaN('abc')")).toBe(true);
    expect(evalIn('', 'isNaN(5)')).toBe(false);
  });

  it('captura console.log sem imprimir no host', () => {
    const mod = loadModule([
      {
        name: 'src/main.js',
        code: "console.log('inicio');\nfunction f() { console.log('oi', 1 + 1); console.log([1, 'a'], null); return 0; }",
      },
    ]);
    expect(mod.errors).toEqual([]);
    expect([...mod.output]).toEqual(['inicio']);
    callFunction(mod.scope, 'f', []);
    expect([...mod.output]).toEqual(['inicio', 'oi 2', "[ 1, 'a' ] null"]);
  });
});

describe('isolamento do host', () => {
  it.each(['process', 'window', 'require', 'globalThis', 'eval', 'Function', 'setTimeout', 'document'])(
    '%s não existe no escopo',
    (name) => {
      const error = errorOf(() => evalIn('', name));
      expect(error.kind).toBe('ReferenceError');
      expect(error.message).toBe(`${name} is not defined`);
    },
  );
});

describe('escopo compartilhado entre arquivos', () => {
  it('funções de arquivos diferentes se enxergam, independente da ordem', () => {
    const mod = loadModule([
      { name: 'src/a.js', code: 'function usa() { return ajuda() + TAXA; }' },
      { name: 'src/b.js', code: 'function ajuda() { return 41; }\nconst TAXA = 1;' },
    ]);
    expect(mod.errors).toEqual([]);
    expect(callFunction(mod.scope, 'usa', [])).toBe(42);
  });

  it('expõe callFunction apenas para funções', () => {
    const mod = load('const valor = 3;');
    expect(() => callFunction(mod.scope, 'valor', [])).toThrow(/is not a function/);
    expect(() => callFunction(mod.scope, 'inexistente', [])).toThrow(/is not defined/);
  });
});

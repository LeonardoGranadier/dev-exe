import { syntaxError } from './errors';
import { tokenize, type Token } from './tokenizer';

export type Literal = number | string | boolean | null | undefined;
export type AssignOp = '=' | '+=' | '-=' | '*=' | '/=';
export type BinaryOp =
  | '+' | '-' | '*' | '/' | '%'
  | '<' | '<=' | '>' | '>='
  | '===' | '!==' | '==' | '!=';
export type DeclKind = 'const' | 'let' | 'var';

export type Expr =
  | { type: 'Literal'; value: Literal; line: number }
  | { type: 'Identifier'; name: string; line: number }
  | { type: 'ArrayLiteral'; elements: Expr[]; line: number }
  | { type: 'Member'; object: Expr; property: string; line: number }
  | { type: 'Index'; object: Expr; index: Expr; line: number }
  | { type: 'Unary'; op: '-' | '!'; argument: Expr; line: number }
  | { type: 'Binary'; op: BinaryOp; left: Expr; right: Expr; line: number }
  | { type: 'Logical'; op: '&&' | '||'; left: Expr; right: Expr; line: number }
  | { type: 'Conditional'; test: Expr; consequent: Expr; alternate: Expr; line: number }
  | { type: 'Call'; callee: Expr; args: Expr[]; line: number }
  | { type: 'Assign'; op: AssignOp; target: AssignTarget; value: Expr; line: number }
  | { type: 'Update'; op: '++' | '--'; target: AssignTarget; line: number };

export type AssignTarget = Extract<Expr, { type: 'Identifier' | 'Index' }>;

export type Stmt =
  | { type: 'VarDecl'; kind: DeclKind; name: string; init: Expr | undefined; line: number }
  | { type: 'FunctionDecl'; name: string; params: string[]; body: Stmt[]; line: number }
  | { type: 'Return'; argument: Expr | undefined; line: number }
  | { type: 'If'; test: Expr; consequent: Stmt; alternate: Stmt | undefined; line: number }
  | { type: 'While'; test: Expr; body: Stmt; line: number }
  | { type: 'For'; init: Stmt | undefined; test: Expr | undefined; update: Expr | undefined; body: Stmt; line: number }
  | { type: 'Block'; body: Stmt[]; line: number }
  | { type: 'ExprStmt'; expr: Expr; line: number }
  | { type: 'Empty'; line: number };

const RESERVED = new Set([
  'function', 'const', 'let', 'var', 'return', 'if', 'else', 'while', 'for', 'import', 'export',
]);

const ASSIGN_OPS = new Set<string>(['=', '+=', '-=', '*=', '/=']);

const BINARY_PRECEDENCE = new Map<string, number>([
  ['||', 1],
  ['&&', 2],
  ['===', 3], ['!==', 3], ['==', 3], ['!=', 3],
  ['<', 4], ['<=', 4], ['>', 4], ['>=', 4],
  ['+', 5], ['-', 5],
  ['*', 6], ['/', 6], ['%', 6],
]);

function isAssignable(expr: Expr): expr is AssignTarget {
  return expr.type === 'Identifier' || expr.type === 'Index';
}

class Parser {
  private readonly tokens: Token[];
  private pos = 0;

  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  parseProgram(): Stmt[] {
    const body: Stmt[] = [];
    while (!this.atEnd()) {
      if (this.skipImport()) continue;
      body.push(this.parseStatement());
    }
    return body;
  }

  parseStandaloneExpression(): Expr {
    const expr = this.parseExpression();
    this.match(';');
    if (!this.atEnd()) throw this.unexpected();
    return expr;
  }

  private peek(): Token {
    return this.tokens[this.pos];
  }

  private previous(): Token {
    return this.tokens[Math.max(0, this.pos - 1)];
  }

  private advance(): Token {
    const tok = this.tokens[this.pos];
    if (tok.kind !== 'eof') this.pos++;
    return tok;
  }

  private atEnd(): boolean {
    return this.peek().kind === 'eof';
  }

  private isPunct(value: string): boolean {
    const tok = this.peek();
    return tok.kind === 'punct' && tok.value === value;
  }

  private isIdent(value: string): boolean {
    const tok = this.peek();
    return tok.kind === 'ident' && tok.value === value;
  }

  private match(value: string): boolean {
    if (!this.isPunct(value)) return false;
    this.advance();
    return true;
  }

  private expectPunct(value: string): Token {
    if (!this.isPunct(value)) {
      throw syntaxError(`esperado '${value}', encontrado ${this.describe(this.peek())}`, this.peek().line);
    }
    return this.advance();
  }

  private expectIdent(what: string): string {
    const tok = this.peek();
    if (tok.kind !== 'ident' || RESERVED.has(tok.value)) {
      throw syntaxError(`esperado ${what}, encontrado ${this.describe(tok)}`, tok.line);
    }
    this.advance();
    return tok.value;
  }

  private describe(tok: Token): string {
    if (tok.kind === 'eof') return 'fim do código';
    if (tok.kind === 'string') return `texto "${tok.value}"`;
    return `'${tok.value}'`;
  }

  private unexpected(): Error {
    const tok = this.peek();
    return syntaxError(`token inesperado ${this.describe(tok)}`, tok.line);
  }

  private skipImport(): boolean {
    if (!this.isIdent('import')) return false;
    const startLine = this.advance().line;
    let depth = 0;
    while (!this.atEnd()) {
      const tok = this.peek();
      if (tok.kind === 'punct' && tok.value === '{') depth++;
      if (tok.kind === 'punct' && tok.value === '}') depth--;
      if (depth <= 0 && tok.kind === 'punct' && tok.value === ';') {
        this.advance();
        return true;
      }
      if (depth <= 0 && tok.line > startLine) return true;
      this.advance();
    }
    return true;
  }

  private consumeSemicolon(): void {
    if (this.match(';')) return;
    if (this.atEnd() || this.isPunct('}')) return;
    if (this.peek().line > this.previous().line) return;
    throw this.unexpected();
  }

  private parseStatement(): Stmt {
    const tok = this.peek();

    if (tok.kind === 'ident') {
      switch (tok.value) {
        case 'export':
          this.advance();
          return this.parseStatement();
        case 'function':
          return this.parseFunction();
        case 'const':
        case 'let':
        case 'var': {
          const decl = this.parseVarDecl();
          this.consumeSemicolon();
          return decl;
        }
        case 'return':
          return this.parseReturn();
        case 'if':
          return this.parseIf();
        case 'while':
          return this.parseWhile();
        case 'for':
          return this.parseFor();
        default:
          break;
      }
    }

    if (this.isPunct('{')) {
      return { type: 'Block', body: this.parseBlockBody(), line: tok.line };
    }
    if (this.match(';')) {
      return { type: 'Empty', line: tok.line };
    }

    const expr = this.parseExpression();
    this.consumeSemicolon();
    return { type: 'ExprStmt', expr, line: tok.line };
  }

  private parseFunction(): Stmt {
    const line = this.advance().line;
    const name = this.expectIdent('nome da função');
    this.expectPunct('(');
    const params: string[] = [];
    if (!this.isPunct(')')) {
      do {
        params.push(this.expectIdent('nome do parâmetro'));
      } while (this.match(','));
    }
    this.expectPunct(')');
    const body = this.parseBlockBody();
    return { type: 'FunctionDecl', name, params, body, line };
  }

  private parseBlockBody(): Stmt[] {
    const open = this.expectPunct('{');
    const body: Stmt[] = [];
    while (!this.isPunct('}')) {
      if (this.atEnd()) throw syntaxError(`bloco '{' não foi fechado`, open.line);
      body.push(this.parseStatement());
    }
    this.advance();
    return body;
  }

  private parseVarDecl(): Stmt {
    const keyword = this.advance();
    const kind = keyword.value as DeclKind;
    const name = this.expectIdent('nome da variável');
    const init = this.match('=') ? this.parseExpression() : undefined;
    return { type: 'VarDecl', kind, name, init, line: keyword.line };
  }

  private parseReturn(): Stmt {
    const keyword = this.advance();
    const endsHere =
      this.atEnd() || this.isPunct(';') || this.isPunct('}') || this.peek().line > keyword.line;
    const argument = endsHere ? undefined : this.parseExpression();
    this.consumeSemicolon();
    return { type: 'Return', argument, line: keyword.line };
  }

  private parseParenthesizedTest(): Expr {
    this.expectPunct('(');
    const test = this.parseExpression();
    this.expectPunct(')');
    return test;
  }

  private parseIf(): Stmt {
    const line = this.advance().line;
    const test = this.parseParenthesizedTest();
    const consequent = this.parseStatement();
    let alternate: Stmt | undefined;
    if (this.isIdent('else')) {
      this.advance();
      alternate = this.parseStatement();
    }
    return { type: 'If', test, consequent, alternate, line };
  }

  private parseWhile(): Stmt {
    const line = this.advance().line;
    const test = this.parseParenthesizedTest();
    const body = this.parseStatement();
    return { type: 'While', test, body, line };
  }

  private parseFor(): Stmt {
    const line = this.advance().line;
    this.expectPunct('(');

    let init: Stmt | undefined;
    if (this.isPunct(';')) {
      this.advance();
    } else if (this.isIdent('const') || this.isIdent('let') || this.isIdent('var')) {
      init = this.parseVarDecl();
      this.expectPunct(';');
    } else {
      const expr = this.parseExpression();
      init = { type: 'ExprStmt', expr, line };
      this.expectPunct(';');
    }

    const test = this.isPunct(';') ? undefined : this.parseExpression();
    this.expectPunct(';');

    const update = this.isPunct(')') ? undefined : this.parseExpression();
    this.expectPunct(')');

    const body = this.parseStatement();
    return { type: 'For', init, test, update, body, line };
  }

  private parseExpression(): Expr {
    const left = this.parseConditional();
    const tok = this.peek();
    if (tok.kind === 'punct' && ASSIGN_OPS.has(tok.value)) {
      if (!isAssignable(left)) throw syntaxError('lado esquerdo da atribuição é inválido', tok.line);
      this.advance();
      const value = this.parseExpression();
      return { type: 'Assign', op: tok.value as AssignOp, target: left, value, line: tok.line };
    }
    return left;
  }

  private parseConditional(): Expr {
    const test = this.parseBinary(1);
    if (!this.isPunct('?')) return test;
    const line = this.advance().line;
    const consequent = this.parseExpression();
    this.expectPunct(':');
    const alternate = this.parseExpression();
    return { type: 'Conditional', test, consequent, alternate, line };
  }

  private parseBinary(minPrecedence: number): Expr {
    let left = this.parseUnary();
    for (;;) {
      const tok = this.peek();
      const precedence = tok.kind === 'punct' ? BINARY_PRECEDENCE.get(tok.value) : undefined;
      if (precedence === undefined || precedence < minPrecedence) return left;
      this.advance();
      const right = this.parseBinary(precedence + 1);
      if (tok.value === '&&' || tok.value === '||') {
        left = { type: 'Logical', op: tok.value, left, right, line: tok.line };
      } else {
        left = { type: 'Binary', op: tok.value as BinaryOp, left, right, line: tok.line };
      }
    }
  }

  private parseUnary(): Expr {
    const tok = this.peek();
    if (tok.kind === 'punct' && (tok.value === '-' || tok.value === '!')) {
      this.advance();
      return { type: 'Unary', op: tok.value, argument: this.parseUnary(), line: tok.line };
    }
    return this.parsePostfix();
  }

  private parsePostfix(): Expr {
    let expr = this.parsePrimary();
    for (;;) {
      if (this.isPunct('(')) {
        const line = this.advance().line;
        const args = this.parseArguments();
        expr = { type: 'Call', callee: expr, args, line };
      } else if (this.isPunct('.')) {
        this.advance();
        const tok = this.peek();
        if (tok.kind !== 'ident') throw this.unexpected();
        this.advance();
        expr = { type: 'Member', object: expr, property: tok.value, line: tok.line };
      } else if (this.isPunct('[')) {
        const line = this.advance().line;
        const index = this.parseExpression();
        this.expectPunct(']');
        expr = { type: 'Index', object: expr, index, line };
      } else {
        break;
      }
    }

    if ((this.isPunct('++') || this.isPunct('--')) && isAssignable(expr)) {
      const tok = this.advance();
      return { type: 'Update', op: tok.value as '++' | '--', target: expr, line: tok.line };
    }
    return expr;
  }

  private parseArguments(): Expr[] {
    const args: Expr[] = [];
    if (this.match(')')) return args;
    do {
      args.push(this.parseExpression());
    } while (this.match(','));
    this.expectPunct(')');
    return args;
  }

  private parsePrimary(): Expr {
    const tok = this.advance();

    if (tok.kind === 'number') {
      return { type: 'Literal', value: tok.number ?? Number(tok.value), line: tok.line };
    }
    if (tok.kind === 'string') {
      return { type: 'Literal', value: tok.value, line: tok.line };
    }
    if (tok.kind === 'eof') {
      throw syntaxError('fim inesperado do código', tok.line);
    }
    if (tok.kind === 'punct') {
      if (tok.value === '(') {
        const inner = this.parseExpression();
        this.expectPunct(')');
        return inner;
      }
      if (tok.value === '[') {
        const elements: Expr[] = [];
        if (!this.isPunct(']')) {
          do {
            elements.push(this.parseExpression());
          } while (this.match(','));
        }
        this.expectPunct(']');
        return { type: 'ArrayLiteral', elements, line: tok.line };
      }
      throw syntaxError(`token inesperado ${this.describe(tok)}`, tok.line);
    }

    switch (tok.value) {
      case 'true':
        return { type: 'Literal', value: true, line: tok.line };
      case 'false':
        return { type: 'Literal', value: false, line: tok.line };
      case 'null':
        return { type: 'Literal', value: null, line: tok.line };
      case 'undefined':
        return { type: 'Literal', value: undefined, line: tok.line };
      default:
        break;
    }
    if (RESERVED.has(tok.value)) {
      throw syntaxError(`palavra reservada '${tok.value}' fora de contexto`, tok.line);
    }
    return { type: 'Identifier', name: tok.value, line: tok.line };
  }
}

export function parseProgram(source: string): Stmt[] {
  return new Parser(tokenize(source)).parseProgram();
}

export function parseExpression(source: string): Expr {
  return new Parser(tokenize(source)).parseStandaloneExpression();
}

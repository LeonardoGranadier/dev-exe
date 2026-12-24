export type LangErrorKind = 'SyntaxError' | 'ReferenceError' | 'TypeError' | 'RangeError' | 'Error';

export class LangError extends Error {
  readonly kind: LangErrorKind;
  readonly line: number | undefined;

  constructor(kind: LangErrorKind, message: string, line?: number) {
    super(message);
    this.name = kind;
    this.kind = kind;
    this.line = line;
  }

  toString(): string {
    const head = this.kind === 'Error' ? this.message : `${this.kind}: ${this.message}`;
    return this.line === undefined ? head : `${head} (linha ${this.line})`;
  }
}

export function syntaxError(message: string, line: number): LangError {
  return new LangError('SyntaxError', message, line);
}

import { LangError } from './errors';
import type { Value } from './values';

export const MAX_STEPS = 200000;
export const MAX_CALL_DEPTH = 200;

export class Runtime {
  readonly output: string[] = [];
  private steps = 0;
  depth = 0;

  reset(): void {
    this.steps = 0;
    this.depth = 0;
  }

  tick(): void {
    this.steps++;
    if (this.steps > MAX_STEPS) {
      throw new LangError('Error', 'Tempo limite de execução excedido (loop infinito?)');
    }
  }
}

export type BindingKind = 'const' | 'let' | 'var' | 'function';

export interface Binding {
  value: Value;
  kind: BindingKind;
}

function isRedeclarable(kind: BindingKind): boolean {
  return kind === 'var' || kind === 'function';
}

export class Scope {
  readonly runtime: Runtime;
  readonly parent: Scope | undefined;
  private readonly bindings = new Map<string, Binding>();

  constructor(runtime: Runtime, parent?: Scope) {
    this.runtime = runtime;
    this.parent = parent;
  }

  declare(name: string, value: Value, kind: BindingKind, line: number): void {
    const existing = this.bindings.get(name);
    if (existing && !(isRedeclarable(existing.kind) && isRedeclarable(kind))) {
      throw new LangError('SyntaxError', `Identifier '${name}' has already been declared`, line);
    }
    this.bindings.set(name, { value, kind });
  }

  find(name: string): Binding | undefined {
    return this.bindings.get(name) ?? this.parent?.find(name);
  }
}

import { LangError } from './errors';
import { parseExpression, parseProgram, type AssignOp, type AssignTarget, type BinaryOp, type Expr, type Stmt } from './parser';
import { MAX_CALL_DEPTH, Runtime, Scope } from './scope';
import { createBuiltins } from './builtins';
import {
  binaryOp, getIndex, getProperty, isCallable, isTruthy, setIndex, toNumber,
  type Callable, type UserFunction, type Value,
} from './values';

export interface SourceFile {
  name: string;
  code: string;
}

export interface LoadError {
  file: string;
  message: string;
}

export interface LoadedModule {
  scope: Scope;
  errors: LoadError[];
  output: readonly string[];
}

type ReturnSignal = { kind: 'return'; value: Value } | undefined;

interface Reference {
  get: () => Value;
  set: (value: Value) => void;
}

type CallExpr = Extract<Expr, { type: 'Call' }>;
type AssignExpr = Extract<Expr, { type: 'Assign' }>;
type UpdateExpr = Extract<Expr, { type: 'Update' }>;
type FunctionStmt = Extract<Stmt, { type: 'FunctionDecl' }>;
type ForStmt = Extract<Stmt, { type: 'For' }>;

const COMPOUND_OPERATORS: Record<Exclude<AssignOp, '='>, BinaryOp> = {
  '+=': '+',
  '-=': '-',
  '*=': '*',
  '/=': '/',
};

function convertHostOverflow<T>(run: () => T): T {
  try {
    return run();
  } catch (error) {
    if (error instanceof RangeError) {
      throw new LangError('RangeError', 'Maximum call stack size exceeded');
    }
    throw error;
  }
}

function guarded<T>(runtime: Runtime, run: () => T): T {
  runtime.reset();
  return convertHostOverflow(run);
}

function makeFunction(stmt: FunctionStmt, closure: Scope): UserFunction {
  return { kind: 'function', name: stmt.name, params: stmt.params, body: stmt.body, closure };
}

function hoistFunctions(stmts: Stmt[], scope: Scope): void {
  for (const stmt of stmts) {
    if (stmt.type === 'FunctionDecl') {
      scope.declare(stmt.name, makeFunction(stmt, scope), 'function', stmt.line);
    }
  }
}

function lookupValue(name: string, scope: Scope, line: number): Value {
  const binding = scope.find(name);
  if (!binding) throw new LangError('ReferenceError', `${name} is not defined`, line);
  return binding.value;
}

function describeCallee(expr: Expr): string {
  switch (expr.type) {
    case 'Identifier': return expr.name;
    case 'Member': return `${describeCallee(expr.object)}.${expr.property}`;
    case 'Index': return `${describeCallee(expr.object)}[...]`;
    case 'Call': return `${describeCallee(expr.callee)}(...)`;
    default: return 'expressão';
  }
}

function invoke(callee: Callable, args: Value[], runtime: Runtime): Value {
  if (callee.kind === 'native') return callee.call(args);
  return callUser(callee, args, runtime);
}

function callUser(fn: UserFunction, args: Value[], runtime: Runtime): Value {
  if (runtime.depth >= MAX_CALL_DEPTH) {
    throw new LangError('RangeError', 'Maximum call stack size exceeded');
  }
  const scope = new Scope(runtime, fn.closure);
  fn.params.forEach((param, index) => scope.declare(param, args[index], 'var', 0));
  runtime.depth++;
  try {
    const signal = execBody(fn.body, scope);
    return signal ? signal.value : undefined;
  } finally {
    runtime.depth--;
  }
}

function resolveTarget(target: AssignTarget, scope: Scope): Reference {
  const line = target.line;
  if (target.type === 'Identifier') {
    const binding = scope.find(target.name);
    if (!binding) throw new LangError('ReferenceError', `${target.name} is not defined`, line);
    return {
      get: () => binding.value,
      set: (value) => {
        if (binding.kind === 'const') {
          throw new LangError('TypeError', 'Assignment to constant variable.', line);
        }
        binding.value = value;
      },
    };
  }
  const object = evalExpr(target.object, scope);
  const key = evalExpr(target.index, scope);
  return {
    get: () => getIndex(object, key, line),
    set: (value) => setIndex(object, key, value, line),
  };
}

function evalCall(expr: CallExpr, scope: Scope): Value {
  const callee = evalExpr(expr.callee, scope);
  const args = expr.args.map((arg) => evalExpr(arg, scope));
  if (!isCallable(callee)) {
    throw new LangError('TypeError', `${describeCallee(expr.callee)} is not a function`, expr.line);
  }
  return invoke(callee, args, scope.runtime);
}

function evalAssign(expr: AssignExpr, scope: Scope): Value {
  const ref = resolveTarget(expr.target, scope);
  if (expr.op === '=') {
    const value = evalExpr(expr.value, scope);
    ref.set(value);
    return value;
  }
  const current = ref.get();
  const result = binaryOp(COMPOUND_OPERATORS[expr.op], current, evalExpr(expr.value, scope));
  ref.set(result);
  return result;
}

function evalUpdate(expr: UpdateExpr, scope: Scope): Value {
  const ref = resolveTarget(expr.target, scope);
  const old = toNumber(ref.get());
  ref.set(expr.op === '++' ? old + 1 : old - 1);
  return old;
}

function evalExpr(expr: Expr, scope: Scope): Value {
  scope.runtime.tick();
  switch (expr.type) {
    case 'Literal':
      return expr.value;
    case 'Identifier':
      return lookupValue(expr.name, scope, expr.line);
    case 'ArrayLiteral':
      return expr.elements.map((element) => evalExpr(element, scope));
    case 'Member':
      return getProperty(evalExpr(expr.object, scope), expr.property, expr.line);
    case 'Index': {
      const object = evalExpr(expr.object, scope);
      return getIndex(object, evalExpr(expr.index, scope), expr.line);
    }
    case 'Unary': {
      const value = evalExpr(expr.argument, scope);
      return expr.op === '-' ? -toNumber(value) : !isTruthy(value);
    }
    case 'Binary': {
      const left = evalExpr(expr.left, scope);
      return binaryOp(expr.op, left, evalExpr(expr.right, scope));
    }
    case 'Logical': {
      const left = evalExpr(expr.left, scope);
      const returnLeft = expr.op === '&&' ? !isTruthy(left) : isTruthy(left);
      return returnLeft ? left : evalExpr(expr.right, scope);
    }
    case 'Conditional':
      return isTruthy(evalExpr(expr.test, scope))
        ? evalExpr(expr.consequent, scope)
        : evalExpr(expr.alternate, scope);
    case 'Call':
      return evalCall(expr, scope);
    case 'Assign':
      return evalAssign(expr, scope);
    case 'Update':
      return evalUpdate(expr, scope);
  }
}

function execFor(stmt: ForStmt, scope: Scope): ReturnSignal {
  const loopScope = new Scope(scope.runtime, scope);
  if (stmt.init) execStmt(stmt.init, loopScope);
  while (!stmt.test || isTruthy(evalExpr(stmt.test, loopScope))) {
    const signal = execStmt(stmt.body, loopScope);
    if (signal) return signal;
    if (stmt.update) evalExpr(stmt.update, loopScope);
  }
  return undefined;
}

function execStmt(stmt: Stmt, scope: Scope): ReturnSignal {
  scope.runtime.tick();
  switch (stmt.type) {
    case 'VarDecl': {
      const value = stmt.init ? evalExpr(stmt.init, scope) : undefined;
      scope.declare(stmt.name, value, stmt.kind, stmt.line);
      return undefined;
    }
    case 'FunctionDecl':
      scope.declare(stmt.name, makeFunction(stmt, scope), 'function', stmt.line);
      return undefined;
    case 'Return':
      return { kind: 'return', value: stmt.argument ? evalExpr(stmt.argument, scope) : undefined };
    case 'If':
      if (isTruthy(evalExpr(stmt.test, scope))) return execStmt(stmt.consequent, scope);
      return stmt.alternate ? execStmt(stmt.alternate, scope) : undefined;
    case 'While':
      while (isTruthy(evalExpr(stmt.test, scope))) {
        const signal = execStmt(stmt.body, scope);
        if (signal) return signal;
      }
      return undefined;
    case 'For':
      return execFor(stmt, scope);
    case 'Block':
      return execBody(stmt.body, new Scope(scope.runtime, scope));
    case 'ExprStmt':
      evalExpr(stmt.expr, scope);
      return undefined;
    case 'Empty':
      return undefined;
  }
}

function execBody(stmts: Stmt[], scope: Scope): ReturnSignal {
  hoistFunctions(stmts, scope);
  for (const stmt of stmts) {
    const signal = execStmt(stmt, scope);
    if (signal) return signal;
  }
  return undefined;
}

function formatError(error: unknown): string {
  return error instanceof LangError ? error.toString() : String(error);
}

export function loadModule(sources: SourceFile[]): LoadedModule {
  const runtime = new Runtime();
  const builtins = new Scope(runtime);
  for (const [name, value] of createBuiltins(runtime.output)) {
    builtins.declare(name, value, 'const', 0);
  }
  const globals = new Scope(runtime, builtins);
  const errors: LoadError[] = [];

  const parsed: { file: string; body: Stmt[] }[] = [];
  for (const source of sources) {
    try {
      parsed.push({ file: source.name, body: convertHostOverflow(() => parseProgram(source.code)) });
    } catch (error) {
      errors.push({ file: source.name, message: formatError(error) });
    }
  }

  for (const file of parsed) {
    hoistFunctions(file.body, globals);
  }

  for (const file of parsed) {
    try {
      guarded(runtime, () => execBody(file.body, globals));
    } catch (error) {
      errors.push({ file: file.file, message: formatError(error) });
    }
  }

  return { scope: globals, errors, output: runtime.output };
}

export function callFunction(scope: Scope, name: string, args: Value[]): Value {
  return guarded(scope.runtime, () => {
    const binding = scope.find(name);
    if (!binding) throw new LangError('ReferenceError', `${name} is not defined`);
    if (!isCallable(binding.value)) throw new LangError('TypeError', `${name} is not a function`);
    return invoke(binding.value, args, scope.runtime);
  });
}

export function evaluateExpression(code: string, scope: Scope): Value {
  const expr = convertHostOverflow(() => parseExpression(code));
  return guarded(scope.runtime, () => evalExpr(expr, scope));
}

import { LangError } from './errors';
import type { BinaryOp, Stmt } from './parser';
import type { Scope } from './scope';

export const MAX_ARRAY_INDEX = 100000;

export interface UserFunction {
  kind: 'function';
  name: string;
  params: string[];
  body: Stmt[];
  closure: Scope;
}

export interface NativeFunction {
  kind: 'native';
  name: string;
  call: (args: Value[]) => Value;
}

export type Callable = UserFunction | NativeFunction;

export interface HostObject {
  kind: 'object';
  name: string;
  props: Map<string, Value>;
}

export type Value = number | string | boolean | null | undefined | Value[] | Callable | HostObject;

export function isCallable(value: Value): value is Callable {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  return value.kind === 'function' || value.kind === 'native';
}

export function isHostObject(value: Value): value is HostObject {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return false;
  return value.kind === 'object';
}

function isObjectLike(value: Value): value is Value[] | Callable | HostObject {
  return typeof value === 'object' && value !== null;
}

export function isTruthy(value: Value): boolean {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'number') return value !== 0 && !Number.isNaN(value);
  if (typeof value === 'string') return value.length > 0;
  return value !== null && value !== undefined;
}

export function toStr(value: Value): string {
  if (typeof value === 'string') return value;
  if (typeof value === 'number') return String(value);
  if (typeof value === 'boolean') return value ? 'true' : 'false';
  if (value === null) return 'null';
  if (value === undefined) return 'undefined';
  if (Array.isArray(value)) {
    return value.map((item) => (item === null || item === undefined ? '' : toStr(item))).join(',');
  }
  if (isCallable(value)) return `function ${value.name}() { [código] }`;
  return '[object Object]';
}

export function toNumber(value: Value): number {
  if (typeof value === 'number') return value;
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value === null) return 0;
  if (value === undefined) return NaN;
  if (typeof value === 'string') return value.trim() === '' ? 0 : Number(value);
  if (Array.isArray(value)) return toNumber(toStr(value));
  return NaN;
}

export function inspect(value: Value, nested = false): string {
  if (typeof value === 'string') return nested ? `'${value}'` : value;
  if (Array.isArray(value)) {
    return value.length === 0 ? '[]' : `[ ${value.map((item) => inspect(item, true)).join(', ')} ]`;
  }
  if (isCallable(value)) return `[Function: ${value.name}]`;
  if (isHostObject(value)) return `[object ${value.name}]`;
  return toStr(value);
}

function looseEquals(a: Value, b: Value): boolean {
  if (a === b) return true;
  if (a === null || a === undefined || b === null || b === undefined) {
    return (a === null || a === undefined) && (b === null || b === undefined);
  }
  if (isObjectLike(a) && isObjectLike(b)) return false;
  if (isObjectLike(a)) return looseEquals(toStr(a), b);
  if (isObjectLike(b)) return looseEquals(a, toStr(b));
  if (typeof a === typeof b) return false;
  return toNumber(a) === toNumber(b);
}

function add(a: Value, b: Value): Value {
  if (typeof a === 'string' || typeof b === 'string' || isObjectLike(a) || isObjectLike(b)) {
    return toStr(a) + toStr(b);
  }
  return toNumber(a) + toNumber(b);
}

function compareStrings(op: '<' | '<=' | '>' | '>=', a: string, b: string): boolean {
  switch (op) {
    case '<': return a < b;
    case '<=': return a <= b;
    case '>': return a > b;
    case '>=': return a >= b;
  }
}

function compareNumbers(op: '<' | '<=' | '>' | '>=', a: number, b: number): boolean {
  switch (op) {
    case '<': return a < b;
    case '<=': return a <= b;
    case '>': return a > b;
    case '>=': return a >= b;
  }
}

export function binaryOp(op: BinaryOp, a: Value, b: Value): Value {
  switch (op) {
    case '+': return add(a, b);
    case '-': return toNumber(a) - toNumber(b);
    case '*': return toNumber(a) * toNumber(b);
    case '/': return toNumber(a) / toNumber(b);
    case '%': return toNumber(a) % toNumber(b);
    case '===': return a === b;
    case '!==': return a !== b;
    case '==': return looseEquals(a, b);
    case '!=': return !looseEquals(a, b);
    case '<':
    case '<=':
    case '>':
    case '>=':
      if (typeof a === 'string' && typeof b === 'string') return compareStrings(op, a, b);
      return compareNumbers(op, toNumber(a), toNumber(b));
  }
}

function readOnly(name: string, line: number): LangError {
  return new LangError('TypeError', `Cannot assign to read only property '${name}'`, line);
}

export function getProperty(object: Value, name: string, line: number): Value {
  if (Array.isArray(object) || typeof object === 'string') {
    return name === 'length' ? object.length : undefined;
  }
  if (isHostObject(object)) return object.props.get(name);
  if (object === null || object === undefined) {
    throw new LangError('TypeError', `Cannot read properties of ${toStr(object)} (reading '${name}')`, line);
  }
  return undefined;
}

export function getIndex(object: Value, key: Value, line: number): Value {
  if (typeof key === 'string') return getProperty(object, key, line);
  if (Array.isArray(object)) {
    return typeof key === 'number' && Number.isInteger(key) && key >= 0 ? object[key] : undefined;
  }
  if (typeof object === 'string') {
    return typeof key === 'number' && Number.isInteger(key) && key >= 0 && key < object.length
      ? object.charAt(key)
      : undefined;
  }
  if (object === null || object === undefined) {
    throw new LangError('TypeError', `Cannot read properties of ${toStr(object)} (reading '${toStr(key)}')`, line);
  }
  return undefined;
}

export function setIndex(object: Value, key: Value, value: Value, line: number): void {
  if (Array.isArray(object)) {
    if (typeof key !== 'number' || !Number.isInteger(key) || key < 0) {
      throw new LangError('TypeError', 'Only non-negative integer array indexes are supported', line);
    }
    if (key > MAX_ARRAY_INDEX) {
      throw new LangError('RangeError', 'Invalid array length', line);
    }
    while (object.length < key) object.push(undefined);
    object[key] = value;
    return;
  }
  if (object === null || object === undefined) {
    throw new LangError('TypeError', `Cannot set properties of ${toStr(object)} (setting '${toStr(key)}')`, line);
  }
  throw readOnly(toStr(key), line);
}

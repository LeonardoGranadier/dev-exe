import { inspect, isTruthy, toNumber, toStr, type HostObject, type NativeFunction, type Value } from './values';

function native(name: string, call: (args: Value[]) => Value): NativeFunction {
  return { kind: 'native', name, call };
}

function numeric1(name: string, fn: (x: number) => number): NativeFunction {
  return native(name, (args) => fn(toNumber(args[0])));
}

function numeric2(name: string, fn: (x: number, y: number) => number): NativeFunction {
  return native(name, (args) => fn(toNumber(args[0]), toNumber(args[1])));
}

function host(name: string, entries: [string, Value][]): HostObject {
  return { kind: 'object', name, props: new Map<string, Value>(entries) };
}

function mathObject(): HostObject {
  return host('Math', [
    ['PI', Math.PI],
    ['round', numeric1('round', Math.round)],
    ['floor', numeric1('floor', Math.floor)],
    ['ceil', numeric1('ceil', Math.ceil)],
    ['abs', numeric1('abs', Math.abs)],
    ['sqrt', numeric1('sqrt', Math.sqrt)],
    ['pow', numeric2('pow', Math.pow)],
    ['max', native('max', (args) => Math.max(...args.map(toNumber)))],
    ['min', native('min', (args) => Math.min(...args.map(toNumber)))],
  ]);
}

function consoleObject(output: string[]): HostObject {
  return host('console', [
    ['log', native('log', (args) => {
      output.push(args.map((arg) => inspect(arg)).join(' '));
      return undefined;
    })],
  ]);
}

export function createBuiltins(output: string[]): Map<string, Value> {
  return new Map<string, Value>([
    ['Math', mathObject()],
    ['console', consoleObject(output)],
    ['Number', native('Number', (args) => (args.length === 0 ? 0 : toNumber(args[0])))],
    ['String', native('String', (args) => (args.length === 0 ? '' : toStr(args[0])))],
    ['Boolean', native('Boolean', (args) => isTruthy(args[0]))],
    ['isNaN', native('isNaN', (args) => Number.isNaN(toNumber(args[0])))],
    ['parseInt', native('parseInt', (args) => {
      const match = /^[+-]?\d+/.exec(toStr(args[0]).trimStart());
      return match ? Number(match[0]) : NaN;
    })],
    ['parseFloat', native('parseFloat', (args) => {
      const match = /^[+-]?(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?/.exec(toStr(args[0]).trimStart());
      return match ? Number(match[0]) : NaN;
    })],
  ]);
}

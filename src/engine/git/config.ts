export type ConfigMap = Map<string, string>;

const SECTION_LINE = /^\s*\[([^\]\s"]+)(?:\s+"([^"]*)")?\]\s*$/;
const KEY_LINE = /^\s*([A-Za-z][A-Za-z0-9-]*)\s*=\s*(.*?)\s*$/;

export function parseConfig(text: string): ConfigMap {
  const map: ConfigMap = new Map();
  let prefix = '';
  for (const raw of text.split('\n')) {
    const section = SECTION_LINE.exec(raw);
    if (section) {
      const [, name, sub] = section;
      prefix = sub === undefined ? name : `${name}.${sub}`;
      continue;
    }
    const entry = KEY_LINE.exec(raw);
    if (entry && prefix) map.set(`${prefix}.${entry[1]}`, entry[2]);
  }
  return map;
}

export function serializeConfig(map: ConfigMap): string {
  const sections = new Map<string, Array<[string, string]>>();
  for (const [dotted, value] of map) {
    const parts = dotted.split('.');
    const key = parts.pop() ?? '';
    const header = parts.length > 1 ? `${parts[0]} "${parts.slice(1).join('.')}"` : parts.join('.');
    const list = sections.get(header) ?? [];
    list.push([key, value]);
    sections.set(header, list);
  }
  const blocks: string[] = [];
  for (const [header, entries] of sections) {
    const lines = entries.map(([key, value]) => `\t${key} = ${value}`);
    blocks.push([`[${header}]`, ...lines].join('\n'));
  }
  return blocks.join('\n') + '\n';
}

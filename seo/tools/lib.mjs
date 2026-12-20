// Общее для скриптов анализа: CSV, ключи из .env.
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname } from 'node:path';

export function env(name) {
  if (process.env[name]) return process.env[name];
  if (!existsSync('.env')) return '';
  const line = readFileSync('.env', 'utf8').match(new RegExp(`^\\s*${name}\\s*=\\s*["']?([^"'\\r\\n#]*)`, 'm'));
  return line?.[1]?.trim() ?? '';
}

export function args(argv = process.argv.slice(2)) {
  const flags = {};
  const rest = [];
  for (const a of argv) {
    if (a.startsWith('--')) {
      const [key, ...value] = a.slice(2).split('=');
      flags[key] = value.length ? value.join('=') : true;
    } else rest.push(a);
  }
  return { flags, rest };
}

export const lines = (file) => [...new Set(readFileSync(file, 'utf8').replace(/^\uFEFF/, '').split(/\r?\n/)
  .map((s) => s.trim()).filter((s) => s && !s.startsWith('#')))];

const cell = (v) => `"${String(v ?? '').replace(/"/g, '""')}"`;

export function writeCsv(file, rows) {
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, '\uFEFF' + rows.map((r) => r.map(cell).join(',')).join('\r\n') + '\r\n');
}

export const stamp = () => new Date().toISOString().slice(0, 16).replace(/[:T]/g, '-');

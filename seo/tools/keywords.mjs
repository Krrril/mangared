// Объединяет выгрузки Планировщика ключевых слов Google в один список без дублей.
//
//   node seo/tools/keywords.mjs выгрузка1.csv [выгрузка2.csv …]   — в seo/data/keywords.csv
//     --out=путь.csv
import { readFileSync } from 'node:fs';
import { args, writeCsv } from './lib.mjs';

const { flags, rest } = args();
if (!rest.length) {
  console.error('✖ Укажи один или несколько файлов выгрузки.');
  process.exit(1);
}

const KEYWORD = /^(keyword|ключевое слово)$/i;
const VOLUME = /^(avg\. monthly searches|среднее число запросов в месяц|ср\. число запросов в месяц)$/i;

function read(file) {
  const bytes = readFileSync(file);
  const text = (bytes[0] === 0xff && bytes[1] === 0xfe ? bytes.toString('utf16le') : bytes.toString('utf8')).replace(/^\uFEFF/, '');
  const table = text.split(/\r?\n/).map((line) => line.split(line.includes('\t') ? '\t' : ',').map((c) => c.replace(/^"|"$/g, '').trim()));
  const head = table.findIndex((r) => r.some((c) => KEYWORD.test(c)));
  if (head < 0) throw new Error(`${file}: не нашёл строку с колонкой Keyword`);
  const k = table[head].findIndex((c) => KEYWORD.test(c));
  const v = table[head].findIndex((c) => VOLUME.test(c));
  return table.slice(head + 1).filter((r) => r[k]).map((r) => ({ q: r[k].toLowerCase(), volume: v < 0 ? '' : r[v] ?? '' }));
}

// «1K – 10K», «100», «1 000» → нижняя граница числом, только для сортировки
const number = (v) => {
  const m = String(v).replace(/[\s\u00a0]/g, '').match(/^(\d+(?:[.,]\d+)?)([KМMкм]|тыс\.?|млн)?/i);
  if (!m) return 0;
  const scale = !m[2] ? 1 : /^(m|м|млн)/i.test(m[2]) ? 1e6 : 1e3;
  return Number(m[1].replace(',', '.')) * scale;
};

try {
  const all = new Map();
  for (const file of rest) {
    for (const row of read(file)) {
      const old = all.get(row.q);
      if (!old || number(row.volume) > number(old.volume)) all.set(row.q, row);
    }
  }
  const rows = [...all.values()].sort((a, b) => number(b.volume) - number(a.volume) || a.q.localeCompare(b.q));
  const out = String(flags.out ?? 'seo/data/keywords.csv');
  writeCsv(out, [['Запрос', 'Запросов в месяц'], ...rows.map((r) => [r.q, r.volume])]);
  console.log(`Запросов без дублей: ${rows.length} → ${out}`);
} catch (e) {
  console.error('✖', e.message);
  process.exitCode = 1;
}

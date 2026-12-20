// Заголовки и общие темы страниц конкурентов (замена платного разбора тегов и LSI). Ключи не нужны.
//
//   node seo/tools/tags.mjs <адреса.txt>            — Title, Description, H1–H6 каждой страницы в CSV
//     --min=3   слово или пара слов попадает в список тем, если есть минимум на стольких страницах
//     --out=seo/data/serp/имя.csv
//
// Страницы за защитой от ботов (403) и пустые без JavaScript помечаются в CSV: их открывает Claude в Chrome.
import { writeFileSync } from 'node:fs';
import { args, lines, writeCsv, stamp } from './lib.mjs';

const STOP = new Set(('a about after all also an and any are as at be because been but by can do does for from get has have ' +
  'how if in into is it its just more most new no not of on one only or other our out over so some such than that the ' +
  'their them then there these they this to up us was we what when where which who will with you your ' +
  'и в во не на что он она они с со как а то все так его но да ты к у же вы за бы по только ее мне было вот от меня еще ' +
  'о из ему теперь когда даже ну ли если уже или быть был для это эти этот мы их чем при без также где').split(' '));

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', ndash: '–', mdash: '—', rsquo: '’', lsquo: '‘', hellip: '…' };
const decode = (s) => s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e) => {
  if (e[0] !== '#') return ENTITIES[e.toLowerCase()] ?? m;
  const code = e[1].toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : Number(e.slice(1));
  return code <= 0x10ffff ? String.fromCodePoint(code) : m;
});
const clean = (html) => decode(html.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();
const attr = (tag, name) => tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i'))?.slice(1).find((v) => v !== undefined) ?? '';

export function parse(html) {
  const body = html.replace(/<!--[\s\S]*?-->/g, ' ').replace(/<(script|style|noscript|svg|template)\b[\s\S]*?<\/\1>/gi, ' ');
  const title = clean(body.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1] ?? '');
  const meta = [...body.matchAll(/<meta\b[^>]*>/gi)].map((m) => m[0]).find((t) => attr(t, 'name').toLowerCase() === 'description');
  const heads = [...body.matchAll(/<(h[1-6])\b[^>]*>([\s\S]*?)<\/\1>/gi)].map((m) => [m[1].toUpperCase(), clean(m[2])]).filter((h) => h[1]);
  const text = clean(body.replace(/<head\b[\s\S]*?<\/head>/i, ' '));
  return { title, description: meta ? decode(attr(meta, 'content')).trim() : '', heads, text };
}

function terms(text) {
  const words = text.toLowerCase().match(/[\p{L}][\p{L}'’-]+/gu) ?? [];
  const found = new Set();
  words.forEach((w, i) => {
    if (w.length > 2 && !STOP.has(w)) found.add(w);
    const next = words[i + 1];
    if (next && !STOP.has(w) && !STOP.has(next)) found.add(`${w} ${next}`);
  });
  return found;
}

async function load(url) {
  const response = await fetch(url, {
    headers: { 'User-Agent': 'Mozilla/5.0 (compatible; seo-research/1.0)', Accept: 'text/html' },
    signal: AbortSignal.timeout(20000),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  if (!(response.headers.get('content-type') ?? '').includes('html')) throw new Error('не HTML');
  return parse(await response.text());
}

const { flags, rest } = args();
const [file] = rest;
if (!file) {
  console.error('✖ Укажи файл с адресами, по одному в строке.');
  process.exit(1);
}
const urls = lines(file);
const min = Number(flags.min ?? 3);
const out = String(flags.out ?? `seo/data/serp/tags-${stamp()}.csv`);
const rows = [['URL', 'Title', 'Description', 'Заголовки', 'Слов в тексте', 'Замечание']];
const spread = new Map();
let parsed = 0;

for (const url of urls) {
  try {
    const page = await load(url);
    const words = page.text ? page.text.split(' ').length : 0;
    const empty = words < 50;
    rows.push([url, page.title, page.description, page.heads.map(([tag, t]) => `${tag} ${t}`).join(' | '), words,
      empty ? 'почти пусто без JavaScript' : '']);
    if (!empty) {
      parsed++;
      for (const term of terms(page.text)) spread.set(term, (spread.get(term) ?? 0) + 1);
    }
  } catch (e) {
    rows.push([url, '', '', '', '', `не открылась: ${e.cause?.code ?? e.message}`]);
  }
  writeCsv(out, rows);
}

const common = [...spread].filter(([, n]) => n >= min).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0, 150);
const termsFile = out.replace(/\.csv$/, '') + '.terms.txt';
writeFileSync(termsFile, common.map(([term, n]) => `${n}\t${term}`).join('\n') + '\n');
console.log(`Адресов: ${urls.length}, разобрано с текстом: ${parsed} → ${out}`);
console.log(`Темы, общие минимум для ${min} страниц: ${common.length} → ${termsFile}`);
const failed = rows.slice(1).filter((r) => r[5]);
if (failed.length) console.log(`Не разобраны или пустые: ${failed.length} (см. колонку «Замечание»).`);

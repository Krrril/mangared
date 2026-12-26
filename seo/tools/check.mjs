// Проверка статей перед коммитом.
//
//   node seo/tools/check.mjs                      — все статьи content/blog/*.md
//   node seo/tools/check.mjs --guard <файл.md>    — после humanizer: числа и ссылки те же, что в последнем коммите
//
// Ошибка (код 1) блокирует коммит, предупреждение разбирается глазами.
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { basename } from 'node:path';
import { args } from './lib.mjs';

const DIR = 'content/blog';
// адреса сайта, на которые можно ссылаться; добавляйте новые разделы по мере появления
const ROUTES = [/^\/$/, /^\/(catalog|search|top|updates|originals|categories|publish-guide|become-author|premium|terms|privacy|publishing-rules)$/, /^\/catalog\/[a-z-]+$/, /^\/(title|originals|author)\/[^/]+$/, /^\/blog$/];

function parse(text) {
  const m = text.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?/);
  if (!m) return { meta: {}, body: text };
  const meta = {};
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z][\w-]*):\s*(.*)$/);
    if (kv) meta[kv[1]] = kv[2].trim().replace(/^["']|["']$/g, '');
  }
  return { meta, body: text.slice(m[0].length) };
}

const noCode = (s) => s.replace(/```[\s\S]*?```/g, ' ').replace(/<!--[\s\S]*?-->/g, ' ');
const links = (s) => [...s.matchAll(/\]\(\s*([^)\s]+)[^)]*\)/g), ...s.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
const numbers = (s) => (s.replace(/\]\([^)]*\)/g, ']').match(/\d+(?:[.,]\d+)*/g) ?? []).map((n) => n.replace(/,(?=\d{3}\b)/g, ''));

function shingles(body) {
  const words = body.toLowerCase().replace(/\]\([^)]*\)/g, ' ').match(/[\p{L}\p{N}]+/gu) ?? [];
  const set = new Set();
  for (let i = 0; i + 5 <= words.length; i++) set.add(words.slice(i, i + 5).join(' '));
  return set;
}

function guard(file) {
  const now = readFileSync(file, 'utf8');
  let before;
  try {
    before = execFileSync('git', ['show', `HEAD:./${file.replace(/\\/g, '/')}`], { encoding: 'utf8' });
  } catch {
    console.error('✖ Черновика нет в git. Сначала закоммитьте его, потом запускайте humanizer.');
    process.exit(1);
  }
  let bad = false;
  for (const [name, pick] of [['числа', numbers], ['ссылки', links]]) {
    const a = pick(before).sort();
    const b = pick(now).sort();
    const minus = (x, y) => { const left = [...y]; return x.filter((v) => { const i = left.indexOf(v); if (i < 0) return true; left.splice(i, 1); return false; }); };
    const lost = minus(a, b);
    const added = minus(b, a);
    if (lost.length || added.length) {
      bad = true;
      console.log(`✖ изменились ${name}: пропали [${lost.join(', ')}], появились [${added.join(', ')}]`);
    }
  }
  if (!bad) console.log('Числа и ссылки не изменились.');
  process.exitCode = bad ? 1 : 0;
}

function checkAll() {
  if (!existsSync(DIR)) return console.log(`Папки ${DIR} ещё нет: статей нет.`);
  const files = readdirSync(DIR).filter((f) => f.endsWith('.md')).map((f) => `${DIR}/${f}`);
  const errors = [];
  const warnings = [];
  const pages = files.map((file) => ({ file, ...parse(readFileSync(file, 'utf8')) }));
  const slugs = new Set(pages.map((p) => p.meta.slug));
  const titles = new Map();

  for (const { file, meta, body } of pages) {
    const err = (t) => errors.push(`${file}: ${t}`);
    const warn = (t) => warnings.push(`${file}: ${t}`);
    for (const key of ['title', 'description', 'slug', 'lang', 'h1', 'date']) if (!meta[key]) err(`нет поля ${key}`);
    if (meta.slug && meta.slug !== basename(file, '.md')) err(`slug «${meta.slug}» не совпадает с именем файла`);
    if (meta.title?.length > 60) warn(`title ${meta.title.length} знаков (цель до 60)`);
    if (meta.description && (meta.description.length < 70 || meta.description.length > 160)) warn(`description ${meta.description.length} знаков (цель 70–160)`);
    const key = `${meta.lang}|${meta.title}`;
    if (meta.title && titles.has(key)) err(`такой же title, как в ${titles.get(key)}`);
    titles.set(key, file);
    const text = noCode(body);
    if (/^#\s/m.test(text)) err('в тексте есть «# »: H1 один и берётся из поля h1');
    if (/TODO|TBD|lorem ipsum|\[ЗАПОЛНИТЬ\]|\?\?\?/i.test(text)) err('в тексте осталась заглушка');
    for (const href of links(text)) {
      if (href.startsWith('#')) continue;
      if (/^https?:\/\/(www\.)?mangagreen\.com/i.test(href)) warn(`внутреннюю ссылку писать без домена: ${href}`);
      if (!href.startsWith('/')) continue;
      const path = href.split(/[?#]/)[0];
      const article = path.match(/^\/blog\/([^/]+)$/)?.[1];
      if (article ? !slugs.has(article) : !ROUTES.some((r) => r.test(path))) err(`ссылка на несуществующий адрес ${href}`);
    }
    if (/!\[[^\]]*\]\(\s*https?:/.test(text)) warn('картинка с чужого адреса: ставьте свои или разрешённые, файлом в public/');
    if (/!\[\s*\]\(/.test(text)) err('картинка без alt');
    for (const [kind, path] of [['ТЗ', `seo/tz/${meta.slug}.md`], ['журнала факт-чека', `seo/factcheck/${meta.slug}.md`]]) {
      if (meta.slug && !existsSync(path)) err(`нет ${kind}: ${path}`);
    }
  }

  const sets = pages.map((p) => shingles(p.body));
  for (let i = 0; i < pages.length; i++) {
    for (let j = i + 1; j < pages.length; j++) {
      if (pages[i].meta.lang !== pages[j].meta.lang || !sets[i].size || !sets[j].size) continue;
      const same = [...sets[i]].filter((s) => sets[j].has(s)).length;
      const share = same / Math.min(sets[i].size, sets[j].size);
      if (share > 0.25) warnings.push(`похожие статьи (${Math.round(share * 100)}% общего): ${pages[i].file} и ${pages[j].file}`);
    }
  }

  warnings.forEach((w) => console.log(`! ${w}`));
  errors.forEach((e) => console.log(`✖ ${e}`));
  console.log(`Статей: ${pages.length}, ошибок: ${errors.length}, предупреждений: ${warnings.length}.`);
  process.exitCode = errors.length ? 1 : 0;
}

const { flags, rest } = args();
if (flags.guard) guard(typeof flags.guard === 'string' ? flags.guard : rest[0]);
else checkAll();

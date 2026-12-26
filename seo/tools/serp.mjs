// Выдача Google через Serper (замена съёма топ-10 в платных SEO-сервисах). Ключ — SERPER_API_KEY в .env.
//
//   node seo/tools/serp.mjs seo/queries/start.txt          — показать, сколько запросов уйдёт (ничего не тратит)
//   node seo/tools/serp.mjs seo/queries/start.txt --yes    — снять топ-10
//     --gl=us   страна выдачи     --hl=en   язык     --out=seo/data/serp/имя.csv
//
// Результат: CSV (запрос, позиция, домен, адрес, заголовок), файл .urls.txt для tags.mjs и сводка в консоли.
import { writeFileSync } from 'node:fs';
import { env, args, lines, writeCsv, stamp } from './lib.mjs';

// площадки, где заголовки страниц разбирать незачем
const PLATFORM = /(^|\.)(reddit\.com|quora\.com|youtube\.com|facebook\.com|instagram\.com|tiktok\.com|x\.com|twitter\.com|pinterest\.[a-z.]+|wikipedia\.org|play\.google\.com|apps\.apple\.com|amazon\.[a-z.]+)$/;

const { flags, rest } = args();
const [file] = rest;

async function search(key, q, gl, hl) {
  const response = await fetch('https://google.serper.dev/search', {
    method: 'POST',
    headers: { 'X-API-KEY': key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ q, gl, hl, num: 10 }),
    signal: AbortSignal.timeout(30000),
  });
  if (!response.ok) throw new Error(`Serper ответил ${response.status}: ${(await response.text()).slice(0, 200)}`);
  return (await response.json()).organic ?? [];
}

try {
  if (!file) throw new Error('Укажи файл с запросами, по одному в строке.');
  const queries = lines(file);
  const gl = String(flags.gl ?? 'us');
  const hl = String(flags.hl ?? 'en');
  if (!queries.length) throw new Error('В файле нет запросов.');
  console.log(`Запросов: ${queries.length}, страна ${gl}, язык ${hl}. Уйдёт запросов Serper: ${queries.length}.`);
  if (!flags.yes) {
    console.log('Ничего не отправлено. Добавь --yes, чтобы снять выдачу.');
    process.exit(0);
  }
  const key = env('SERPER_API_KEY');
  if (!key) throw new Error('Нет ключа. Впиши в .env строку SERPER_API_KEY=… (ключ на https://serper.dev).');

  const out = String(flags.out ?? `seo/data/serp/top10-${gl}-${hl}-${stamp()}.csv`);
  const rows = [['Запрос', '№', 'Домен', 'URL', 'Title']];
  const domains = new Map();
  const urls = new Set();
  let done = 0;
  for (const q of queries) {
    let items;
    try {
      items = await search(key, q, gl, hl);
    } catch (e) {
      console.error(`✖ «${q}»: ${e.message}`);
      process.exitCode = 1;
      break; // не тратим запросы дальше, пока причина не ясна; снятое уже сохранено
    }
    items.slice(0, 10).forEach((item, i) => {
      const domain = new URL(item.link).hostname.replace(/^www\./, '');
      rows.push([q, item.position ?? i + 1, domain, item.link, item.title]);
      if (!PLATFORM.test(domain)) urls.add(item.link);
      const seen = domains.get(domain) ?? new Set();
      seen.add(q);
      domains.set(domain, seen);
    });
    done++;
    writeCsv(out, rows); // после каждого запроса: при обрыве оплаченное не теряется
  }
  if (!done) process.exit(1);
  const urlsFile = out.replace(/\.csv$/, '') + '.urls.txt';
  writeFileSync(urlsFile, [...urls].join('\n') + '\n');
  console.log(`\nСнято запросов: ${done} из ${queries.length} → ${out}`);
  console.log(`Адреса для разбора заголовков: ${urlsFile}`);
  console.log('\nКто чаще встречается (домен — в скольких запросах):');
  for (const [domain, seen] of [...domains].sort((a, b) => b[1].size - a[1].size).slice(0, 15)) {
    console.log(`  ${domain.padEnd(32)} ${seen.size}`);
  }
} catch (e) {
  console.error('✖', e.message);
  process.exitCode = 1;
}

import fs from 'node:fs'
const { prisma } = await import('./src/db.js')
const { signToken } = await import('./src/utils/jwt.js')
const covers = ['latent-of-hema.webp', 'janet.webp', 'my-prey.webp', 'flesh-and-ash.webp']
const pages = covers.map((c) => `http://localhost:5173/hero-authors/${c}`)
const rows = [
  ['farlo', 'Farlo Alvaro', 'LATENT OF HEMA', 0, 'manga'],
  ['scarlet', 'Скарлет Пепси', 'Джанет', 1, 'manhwa'],
  ['sabina', 'Сабина Ходжиева', 'My prey', 2, 'manga'],
  ['bymbymi4', 'Bymbymi4', 'Плоть и пепел', 3, 'comic'],
] as const
const tokens: Record<string, string> = {}
let firstManga = '', firstChapter = ''
for (const [username, name, title, ci, type] of rows) {
  const u = await prisma.user.create({ data: { email: `${username}@test.local`, name, passwordHash: 'x', isAdmin: username === 'farlo' } })
  tokens[username] = signToken({ userId: u.id })
  const p = await prisma.authorProfile.create({ data: { userId: u.id, username, displayName: name, bio: 'Тестовая биография автора.' } })
  const m = await prisma.userManga.create({ data: { authorId: p.id, title, description: 'Тестовое описание работы для проверки страниц.', coverUrl: pages[ci], genres: ['Action', 'Drama'], contentType: type, ageRating: 'twelve_plus', status: 'published', rulesAgreedAt: new Date() } })
  for (let n = 1; n <= 3; n++) {
    const ch = await prisma.chapter.create({ data: { mangaId: m.id, number: n, title: `Глава ${n}`, pages } })
    if (!firstManga) { firstManga = m.id; firstChapter = ch.id }
  }
}
fs.writeFileSync(process.argv[2], JSON.stringify({ tokens, firstManga, firstChapter }))
console.log('seeded')
await prisma.$disconnect()

import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'

export default defineConfig({
  plugins: [react()],
  server: {
    proxy: {
      // Локальный аналог прокси обложек с Vercel (см. api/cover.ts): тот же путь
      // /covers/<uuid>/<файл>, честный User-Agent. Только для разработки.
      // То же для запасного пути страниц глав (см. api/page.ts).
      '/pages': {
        target: 'https://uploads.mangadex.org',
        changeOrigin: true,
        headers: { 'User-Agent': 'MangaGreen/1.0 (+https://www.mangagreen.com)' },
        rewrite: (path) => path.replace(/^\/pages/, ''),
      },
      '/covers': {
        target: 'https://uploads.mangadex.org',
        changeOrigin: true,
        headers: { 'User-Agent': 'MangaGreen/1.0 (+https://www.mangagreen.com)' },
      },
    },
  },
})

import { useTranslation } from 'react-i18next'
import styles from './ArticleLink.module.css'

export type ArticleSlug = 'how-to-publish-manga-online' | 'manga-vs-manhwa-vs-manhua' | 'where-to-start-reading-manga'

const TEXT_KEY: Record<ArticleSlug, string> = {
  'how-to-publish-manga-online': 'articles.howToPublish',
  'manga-vs-manhwa-vs-manhua': 'articles.mangaVsManhwa',
  'where-to-start-reading-manga': 'articles.whereToStart',
}

/**
 * Ссылка на статью блога. Статьи это статические страницы (scripts/build-blog.mjs), поэтому
 * обычный <a>, а не роутер. Русский интерфейс ведёт на русскую версию (-ru), остальные на английскую.
 */
export default function ArticleLink({ slug }: { slug: ArticleSlug }) {
  const { t, i18n } = useTranslation()
  const href = `/blog/${slug}${i18n.language.startsWith('ru') ? '-ru' : ''}`
  return (
    <p className={styles.wrap}>
      <a href={href} className={styles.link}>
        {t(TEXT_KEY[slug])}
      </a>
    </p>
  )
}

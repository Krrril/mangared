import { useEffect, useState } from 'react'
import { ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { BLOG_ENABLED } from '../config/blog'
import styles from './LatestArticles.module.css'

interface Post {
  slug: string
  title: string
  lead?: string
  date: string
}

/** Три свежие статьи блога на главной. Список создаёт scripts/build-blog.mjs (posts.json); нет файла или статей — блок не показывается. */
export default function LatestArticles() {
  const { t } = useTranslation()
  const [posts, setPosts] = useState<Post[]>([])

  useEffect(() => {
    if (!BLOG_ENABLED) return
    fetch('/blog/posts.json')
      .then((r) => (r.ok && (r.headers.get('content-type') ?? '').includes('json') ? r.json() : []))
      .then((list: Post[]) => setPosts(Array.isArray(list) ? list.filter((p) => p.title).slice(0, 3) : []))
      .catch(() => {})
  }, [])

  if (posts.length === 0) return null

  return (
    <section>
      <div className={styles.header}>
        <h2 className={styles.title}>{t('home.blogTitle')}</h2>
        <a href="/blog" className={styles.seeAll}>
          {t('home.blogAll')} <ChevronRight size={16} />
        </a>
      </div>
      <div className={styles.grid}>
        {posts.map((post) => (
          <a key={post.slug} href={`/blog/${post.slug}`} className={styles.card}>
            <h3 className={styles.cardTitle}>{post.title}</h3>
            {post.lead && <p className={styles.cardLead}>{post.lead}</p>}
            <time dateTime={post.date} className={styles.date}>
              {post.date}
            </time>
          </a>
        ))}
      </div>
    </section>
  )
}

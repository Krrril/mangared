import { useTranslation } from 'react-i18next'
import MainLayout from '../../layouts/MainLayout'
import SeoHead from '../../components/SeoHead'
import AuthorTile from '../../components/AuthorTile'
import AuthorCtaBand from '../../components/AuthorCtaBand'
import { groupAuthors, useOriginals } from '../../services/originals/useOriginals'
import styles from './Authors.module.css'

/** Все авторы, опубликовавшие работы на сайте. Профили — /author/<ник>. */
export default function Authors() {
  const { t } = useTranslation()
  const mangas = useOriginals()
  const authors = mangas ? groupAuthors(mangas) : []

  return (
    <MainLayout>
      <SeoHead title={t('seo.pages.authors.title')} description={t('seo.pages.authors.description')} />
      <div>
        <h1 className={styles.heading}>{t('authors.title')}</h1>
        <p className={styles.intro}>{t('authors.intro')}</p>
      </div>
      {mangas === null ? (
        <p className={styles.state}>{t('common.loading')}</p>
      ) : authors.length === 0 ? (
        <p className={styles.state}>{t('authors.empty')}</p>
      ) : (
        <div className={styles.grid}>
          {authors.map((item) => (
            <AuthorTile key={item.author.id} item={item} />
          ))}
        </div>
      )}
      <AuthorCtaBand />
    </MainLayout>
  )
}

import { Link } from 'react-router-dom'
import { PenLine } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import { usePublishCta } from '../hooks/usePublishCta'
import styles from './AuthorCtaBand.module.css'

/** Широкая полоса на главной: автор должен сразу увидеть, что здесь можно опубликоваться бесплатно. */
export default function AuthorCtaBand() {
  const { t } = useTranslation()
  const goToPublish = usePublishCta()

  return (
    <section className={styles.band} aria-labelledby="author-cta-title">
      <div className={styles.text}>
        <p className={styles.badge}>{t('publish.badge')}</p>
        <h2 id="author-cta-title" className={styles.title}>
          {t('home.ctaTitle')}
        </h2>
        <p className={styles.lead}>{t('home.ctaText')}</p>
        <ul className={styles.points}>
          <li>{t('home.ctaPoint1')}</li>
          <li>{t('home.ctaPoint2')}</li>
          <li>{t('home.ctaPoint3')}</li>
        </ul>
      </div>
      <div className={styles.actions}>
        <button type="button" className={styles.primary} onClick={goToPublish}>
          <PenLine size={18} />
          {t('publish.cta')}
        </button>
        <Link to="/publish-guide" className={styles.secondary}>
          {t('publish.howItWorks')}
        </Link>
      </div>
    </section>
  )
}

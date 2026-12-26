import { useEffect, useState, type CSSProperties } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { Eye, Heart, ExternalLink, Pencil, X, Check } from 'lucide-react'
import { formatCount } from '../../utils/formatCount'
import MainLayout from '../../layouts/MainLayout'
import CoverPlaceholder from '../../components/CoverPlaceholder'
import LanguageBadge from '../../components/LanguageBadge'
import { readingPath } from '../../services/readingLanguage'
import CoverDropzone from '../../components/CoverDropzone'
import FollowListModal from '../../components/FollowListModal'
import AvatarLightbox from '../../components/AvatarLightbox'
import AuthorRecentChapters from '../../components/AuthorRecentChapters'
import AuthorBadges from '../../components/AuthorBadges'
import SeoHead from '../../components/SeoHead'
import AgeRatingBadge from '../../components/AgeRatingBadge'
import AvatarWithFrame from '../../components/AvatarWithFrame'
import CardShowcase from '../../components/CardShowcase'
import AuthorCards from '../../components/AuthorCards'
import PremiumBadge from '../../components/PremiumBadge'
import PremiumPicker from '../../components/PremiumPicker'
import { isHttpUrl } from '../../utils/safeUrl'
import { AVATAR_PRESET_IDS, avatarPresetUrl } from '../../constants/avatarPresets'
import { premiumNameClass, accentVars, isPremiumActive, profileThemeBackground } from '../../constants/premium'
import { useAuth } from '../../services/auth/AuthContext'
import { getAuthorProfile, getMyAuthorProfile, toggleFollowAuthor, updateMyAuthorProfile } from '../../services/originals/api'
import { customizePremium } from '../../services/premium/api'
import type { PublicAuthorProfile, SocialLink } from '../../services/originals/types'
import type { PremiumSelectionValue } from '../../components/PremiumPicker'
import { autoLabel, normalizeUrl, platformOf } from '../../lib/socialPlatforms'
import styles from './AuthorProfile.module.css'

interface LinkRow extends SocialLink {
  id: string
}

const MAX_LINKS = 10

export default function AuthorProfile() {
  const { t } = useTranslation()
  const navigate = useNavigate()
  const { username } = useParams<{ username: string }>()
  const { token, user: authUser, refreshUser } = useAuth()

  const [profile, setProfile] = useState<PublicAuthorProfile | null>(null)
  // Локальный "примерочный" оверрайд для не-Premium (см. PremiumPicker,
  // "может примерять, но не сохранять") — ничего не шлёт на бэкенд, просто
  // временно подменяет то, что видно на этой же странице до перезагрузки.
  const [premiumPreview, setPremiumPreview] = useState<PremiumSelectionValue | null>(null)
  const [premiumSaving, setPremiumSaving] = useState(false)
  const [notFound, setNotFound] = useState(false)
  const [followBusy, setFollowBusy] = useState(false)
  const [tab, setTab] = useState<'works' | 'updates'>('works')
  const [followListMode, setFollowListMode] = useState<'followers' | 'following' | null>(null)

  const [editing, setEditing] = useState(false)
  const [profileAvatarUrl, setProfileAvatarUrl] = useState<string | null>(null)
  const [profileLinks, setProfileLinks] = useState<LinkRow[]>([])
  const [profileContact, setProfileContact] = useState('')
  const [profileSaving, setProfileSaving] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [avatarLightboxOpen, setAvatarLightboxOpen] = useState(false)

  useEffect(() => {
    if (!username) return
    getAuthorProfile(username, token)
      .then((p) => {
        setProfile(p)
        // Пришли по старому нику или другому регистру: API ответил 301 на
        // актуальный адрес, а в теле — уже актуальный username. Поправляем
        // адресную строку без лишней записи в истории.
        if (p.username && p.username !== username) navigate(`/author/${p.username}`, { replace: true })
      })
      .catch(() => setNotFound(true))
  }, [username, token])

  async function handleFollowToggle() {
    if (!token || !username || !profile) return
    setFollowBusy(true)
    try {
      const { following } = await toggleFollowAuthor(token, username)
      setProfile((p) => (p ? { ...p, isFollowing: following, followersCount: p.followersCount + (following ? 1 : -1) } : p))
    } catch {
      // тихо игнорируем — счётчик просто не обновится, не критично для UX
    } finally {
      setFollowBusy(false)
    }
  }

  function startEditing() {
    if (!profile) return
    setProfileAvatarUrl(profile.avatarUrl)
    setProfileLinks(profile.socialLinks.map((l) => ({ id: crypto.randomUUID(), ...l })))
    setProfileError(null)
    setProfileContact('')
    setEditing(true)
    // Контакт приватный и в публичном профиле его нет: подгружаем из «моего» профиля.
    if (token) getMyAuthorProfile(token).then((me) => setProfileContact(me.contact ?? '')).catch(() => {})
  }

  function addLinkRow() {
    setProfileLinks((prev) => (prev.length >= MAX_LINKS ? prev : [...prev, { id: crypto.randomUUID(), label: '', url: '' }]))
  }

  function updateLinkRow(id: string, patch: Partial<Pick<LinkRow, 'label' | 'url'>>) {
    setProfileLinks((prev) => prev.map((l) => (l.id === id ? { ...l, ...patch } : l)))
  }

  function removeLinkRow(id: string) {
    setProfileLinks((prev) => prev.filter((l) => l.id !== id))
  }

  async function handleSaveProfile() {
    if (!token) return
    // Ссылку без названия не выбрасываем: название берём из адреса.
    const socialLinks = profileLinks
      .filter((l) => l.url.trim())
      .map((l) => ({ url: normalizeUrl(l.url), label: l.label.trim() || autoLabel(l.url) || l.url.trim().slice(0, 30) }))

    setProfileSaving(true)
    setProfileError(null)
    try {
      const updated = await updateMyAuthorProfile(token, { avatarUrl: profileAvatarUrl ?? '', socialLinks, contact: profileContact.trim() })
      setProfile((p) => (p ? { ...p, avatarUrl: updated.avatarUrl, socialLinks: updated.socialLinks } : p))
      setEditing(false)
      refreshUser()
    } catch (err) {
      setProfileError(err instanceof Error ? err.message : t('creator.genericError'))
    } finally {
      setProfileSaving(false)
    }
  }

  // Что реально применить сейчас: свой сохранённый выбор (см.
  // useAuth().user — там он приходит без гейтинга по активности, чтобы
  // владелец видел, что сохранено, даже пока Premium не активен) — а если
  // это не-Premium что-то "примерил" на этой странице, временный оверрайд
  // поверх него (см. premiumPreview выше).
  const premiumCurrent: PremiumSelectionValue = premiumPreview ?? {
    avatarFrame: authUser?.avatarFrame ?? null,
    accentColor: authUser?.accentColor ?? null,
    profileTheme: authUser?.profileTheme ?? null,
  }

  async function handleCustomizePremium(patch: Partial<PremiumSelectionValue>) {
    if (!isPremiumActive(authUser)) {
      setPremiumPreview({ ...premiumCurrent, ...patch })
      return
    }
    if (!token) return
    setPremiumSaving(true)
    try {
      const updated = await customizePremium(token, patch)
      setProfile((p) => (p ? { ...p, ...updated, isPremium: true } : p))
      await refreshUser()
    } catch {
      // тихо — поле просто не обновится, не критично для косметики
    } finally {
      setPremiumSaving(false)
    }
  }

  // Что реально нарисовано на странице: то, что сервер отдал как ПРИМЕНЯЕМОЕ
  // (profile.* — с гейтингом по активному Premium, см. publicPremiumFields на
  // бэкенде, для своего профиля тоже: истёкший Premium не применяется, хотя
  // выбор сохранён и виден в PremiumPicker выше) — либо временная "примерка"
  // не-Premium, которая живёт только до перезагрузки страницы.
  const applied: PremiumSelectionValue =
    profile?.isOwnProfile && premiumPreview
      ? premiumPreview
      : {
          avatarFrame: profile?.avatarFrame ?? null,
          accentColor: profile?.accentColor ?? null,
          profileTheme: profile?.profileTheme ?? null,
        }

  const themeBg = profileThemeBackground(applied.profileTheme)

  if (notFound) {
    return (
      <MainLayout>
        <p className={styles.hint}>{t('author.notFound')}</p>
      </MainLayout>
    )
  }

  if (!profile) {
    return (
      <MainLayout>
        <p className={styles.hint}>{t('common.loading')}</p>
      </MainLayout>
    )
  }

  return (
    <MainLayout>
      <SeoHead
        title={t('seo.authorPage.titleTemplate', { name: profile.displayName, username: profile.username })}
        description={t('seo.authorPage.descriptionTemplate', { name: profile.displayName })}
      />
      <div
        className={`${styles.header} ${applied.avatarFrame ? styles.headerFramed : ''} ${applied.accentColor ? styles.headerAccent : ''} ${themeBg ? styles.headerThemed : ''}`}
        style={
          applied.accentColor || themeBg
            ? ({ ...(applied.accentColor ? { borderColor: applied.accentColor } : null), ...(themeBg ? { '--pt-bg': themeBg } : null) } as CSSProperties)
            : undefined
        }
      >
        {(() => {
          const avatarUrl = editing ? profileAvatarUrl : profile.avatarUrl
          const frame = applied.avatarFrame
          return (
            <button
              type="button"
              className={styles.avatarButton}
              onClick={() => avatarUrl && setAvatarLightboxOpen(true)}
              aria-label={t('author.viewAvatar') ?? ''}
              disabled={!avatarUrl}
            >
              <AvatarWithFrame avatarUrl={avatarUrl} name={profile.displayName} size={128} frame={frame} />
            </button>
          )
        })()}

        <h1 className={`${styles.name} ${premiumNameClass(applied.avatarFrame, applied.accentColor)}`} style={accentVars(applied.accentColor)}>
          {profile.displayName}
          {profile.isPremium && <PremiumBadge size={18} className={styles.nameBadge} />}
        </h1>
        <p className={styles.username}>@{profile.username}</p>

        <div className={styles.headerInfo}>
          {editing ? (
            <div className={styles.editForm}>
              <label className={styles.label}>{t('creator.profile.avatar')}</label>
              <CoverDropzone value={profileAvatarUrl} onChange={setProfileAvatarUrl} folder="avatars" />

              <label className={styles.label}>{t('creator.profile.presetAvatars')}</label>
              <div className={styles.presetRow}>
                {AVATAR_PRESET_IDS.map((id, i) => {
                  const url = avatarPresetUrl(id)
                  return (
                    <button
                      key={id}
                      type="button"
                      className={`${styles.presetBtn} ${profileAvatarUrl === url ? styles.presetBtnActive : ''}`}
                      onClick={() => setProfileAvatarUrl(url)}
                      aria-label={`${t('creator.profile.presetAvatars')} ${i + 1}`}
                      aria-pressed={profileAvatarUrl === url}
                    >
                      <img src={url} alt="" width={44} height={44} loading="lazy" />
                    </button>
                  )
                })}
              </div>

              <label className={styles.label}>{t('creator.profile.links')}</label>
              <p className={styles.contactHint}>{t('creator.profile.linksHint', { max: MAX_LINKS })}</p>
              <div className={styles.linkRows}>
                {profileLinks.map((link) => (
                  <div key={link.id} className={styles.linkRow}>
                    <input
                      type="text"
                      className={styles.linkInput}
                      placeholder={t('creator.profile.linkUrlPlaceholder') ?? ''}
                      value={link.url}
                      onChange={(e) => updateLinkRow(link.id, { url: e.target.value })}
                    />
                    <input
                      type="text"
                      className={styles.linkInput}
                      placeholder={autoLabel(link.url) || (t('creator.profile.linkLabelPlaceholder') ?? '')}
                      value={link.label}
                      maxLength={30}
                      onChange={(e) => updateLinkRow(link.id, { label: e.target.value })}
                    />
                    <button
                      type="button"
                      className={styles.removeLinkButton}
                      onClick={() => removeLinkRow(link.id)}
                      aria-label={t('creator.detail.removeDraft') ?? ''}
                    >
                      <X size={14} />
                    </button>
                  </div>
                ))}
              </div>

              {profileLinks.length < MAX_LINKS && (
                <button type="button" className={styles.addLinkButton} onClick={addLinkRow}>
                  + {t('creator.profile.addLink')}
                </button>
              )}

              <label className={styles.label} htmlFor="author-contact">{t('creator.contact.label')}</label>
              <input
                id="author-contact"
                type="text"
                className={styles.linkInput}
                placeholder={t('creator.contact.placeholder') ?? ''}
                value={profileContact}
                maxLength={200}
                onChange={(e) => setProfileContact(e.target.value)}
              />
              <p className={styles.contactHint}>{t('creator.contact.hint')}</p>

              {profileError && <p className={styles.formError}>{profileError}</p>}

              <div className={styles.editFormActions}>
                <button type="button" className={styles.saveButton} onClick={handleSaveProfile} disabled={profileSaving}>
                  <Check size={15} />
                  {profileSaving ? t('common.loading') : t('creator.profile.save')}
                </button>
                <button type="button" className={styles.cancelEditButton} onClick={() => setEditing(false)} disabled={profileSaving}>
                  {t('creator.profile.cancel')}
                </button>
              </div>
            </div>
          ) : (
            <>
              {profile.socialLinks.length > 0 && (
                <div className={styles.socialLinks}>
                  {profile.socialLinks.filter((link) => isHttpUrl(link.url)).map((link, i) => (
                    <a key={i} href={link.url} target="_blank" rel="noopener noreferrer nofollow ugc" className={styles.socialLinkPill}>
                      {platformOf(link.url) ? <span className={styles.platformDot} style={{ background: platformOf(link.url)!.color }} /> : <ExternalLink size={13} />}
                      {link.label}
                    </a>
                  ))}
                </div>
              )}

              {profile.bio && <p className={styles.bio}>{profile.bio}</p>}

              <AuthorBadges profile={profile} />

              <div className={styles.statsRow}>
                <span className={styles.statItem}>
                  <strong>{profile.totalReads}</strong>
                  <span>{t('author.reads')}</span>
                </span>
                <span className={styles.statItem}>
                  <strong>{profile.totalLikes}</strong>
                  <span>{t('author.likes')}</span>
                </span>
                <button type="button" className={styles.statItem} onClick={() => setFollowListMode('followers')}>
                  <strong>{profile.followersCount}</strong>
                  <span>{t('author.followers')}</span>
                </button>
                <button type="button" className={styles.statItem} onClick={() => setFollowListMode('following')}>
                  <strong>{profile.followingCount}</strong>
                  <span>{t('author.followingStat')}</span>
                </button>
              </div>

              <div className={styles.actions}>
                {token && !profile.isOwnProfile && (
                  <button
                    type="button"
                    className={profile.isFollowing ? styles.followingButton : styles.followButton}
                    onClick={handleFollowToggle}
                    disabled={followBusy}
                  >
                    <Heart size={15} fill={profile.isFollowing ? 'currentColor' : 'none'} />
                    {profile.isFollowing ? t('author.following') : t('author.follow')}
                  </button>
                )}
                {isHttpUrl(profile.boostyUrl) && (
                  <a href={profile.boostyUrl} target="_blank" rel="noopener noreferrer" className={styles.supportButton}>
                    <ExternalLink size={15} />
                    {t('author.support')}
                  </a>
                )}
              </div>

              {profile.isOwnProfile && (
                <button type="button" className={styles.editButton} onClick={startEditing}>
                  <Pencil size={14} />
                  {t('creator.profile.edit')}
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {profile.isOwnProfile && !editing && (
        <PremiumPicker
          avatarUrl={profile.avatarUrl}
          name={profile.displayName}
          current={premiumCurrent}
          isPremium={isPremiumActive(authUser)}
          saving={premiumSaving}
          onCustomize={handleCustomizePremium}
        />
      )}

      <AuthorCards username={username!} />
      <CardShowcase username={username!} />

      <div className={styles.tabs} role="tablist">
        <button type="button" role="tab" aria-selected={tab === 'works'} className={`${styles.tab} ${tab === 'works' ? styles.tabActive : ''}`} onClick={() => setTab('works')}>
          {t('author.worksHeading', { count: profile.mangas.length })}
        </button>
        {profile.recentChapters.length > 0 && (
          <button type="button" role="tab" aria-selected={tab === 'updates'} className={`${styles.tab} ${tab === 'updates' ? styles.tabActive : ''}`} onClick={() => setTab('updates')}>
            {t('author.updatesTab')}
          </button>
        )}
      </div>

      {tab === 'updates' && <AuthorRecentChapters chapters={profile.recentChapters} />}

      {tab === 'works' && profile.mangas.length === 0 ? (
        <p className={styles.hint}>{t('author.noWorks')}</p>
      ) : tab === 'works' ? (
        <div className={styles.worksGrid}>
          {profile.mangas.map((m) => (
            <Link key={m.id} to={`/originals/${m.id}`} className={styles.workCard}>
              <div className={styles.workCoverWrap}>
                <CoverPlaceholder
                  cover={{ from: '#2a2a3a', to: '#1a1a24' }}
                  name={m.title}
                  imageUrl={m.coverUrl ?? undefined}
                  className={styles.workCover}
                />
                <AgeRatingBadge rating={m.ageRating} className={styles.workAgeBadge} />
                <LanguageBadge
                  languages={m.languages}
                  primary={m.primaryLanguage}
                  onSelect={(lang) => navigate(readingPath(`/originals/${m.id}`, lang))}
                />
              </div>
              <p className={styles.workTitle}>{m.title}</p>
              <span className={styles.workMeta}>
                {t('common.chapter', { number: m.chaptersCount })}
                {m.viewsCount !== undefined && (
                  <span className={styles.workViews} title={t('stats.views') ?? ''}>
                    <Eye size={12} /> {formatCount(m.viewsCount)}
                  </span>
                )}
              </span>
            </Link>
          ))}
        </div>
      ) : null}

      {followListMode && username && (
        <FollowListModal username={username} mode={followListMode} onClose={() => setFollowListMode(null)} />
      )}

      {avatarLightboxOpen && (editing ? profileAvatarUrl : profile.avatarUrl) && (
        <AvatarLightbox
          src={(editing ? profileAvatarUrl : profile.avatarUrl)!}
          alt={profile.displayName}
          onClose={() => setAvatarLightboxOpen(false)}
        />
      )}
    </MainLayout>
  )
}

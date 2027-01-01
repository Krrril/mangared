import { Fragment, Suspense, type ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import { MANGADEX_ENABLED } from '../config/mangadex'
import { useTranslation } from 'react-i18next'
import { lazyPage } from '../utils/lazyPage'
import Home from '../pages/Home/Home'
const TitlePage = lazyPage(() => import('../pages/TitlePage/TitlePage'))
const Reader = lazyPage(() => import('../pages/Reader/Reader'))
const Search = lazyPage(() => import('../pages/Search/Search'))
const Categories = lazyPage(() => import('../pages/Categories/Categories'))
const Top = lazyPage(() => import('../pages/Top/Top'))
const Library = lazyPage(() => import('../pages/Library/Library'))
const Wallet = lazyPage(() => import('../pages/Wallet/Wallet'))
const Cards = lazyPage(() => import('../pages/Cards/Cards'))
const Favorites = lazyPage(() => import('../pages/Favorites/Favorites'))
const History = lazyPage(() => import('../pages/History/History'))
const Updates = lazyPage(() => import('../pages/Updates/Updates'))
const Auth = lazyPage(() => import('../pages/Auth/Auth'))
const ForgotPassword = lazyPage(() => import('../pages/ForgotPassword/ForgotPassword'))
const ResetPassword = lazyPage(() => import('../pages/ResetPassword/ResetPassword'))
const AuthYandexComplete = lazyPage(() => import('../pages/AuthYandexComplete/AuthYandexComplete'))
const Admin = lazyPage(() => import('../pages/Admin/Admin'))
const CreatorHome = lazyPage(() => import('../pages/Creator/CreatorHome'))
const NewManga = lazyPage(() => import('../pages/Creator/NewManga'))
const MangaDetail = lazyPage(() => import('../pages/Creator/MangaDetail'))
const AuthorProfile = lazyPage(() => import('../pages/Author/AuthorProfile'))
const OriginalsCatalog = lazyPage(() => import('../pages/Originals/OriginalsCatalog'))
const Authors = lazyPage(() => import('../pages/Authors/Authors'))
const Forum = lazyPage(() => import('../pages/Forum/Forum'))
const ForumTopic = lazyPage(() => import('../pages/Forum/ForumTopic'))
const OriginalDetail = lazyPage(() => import('../pages/Originals/OriginalDetail'))
const PrivacyPolicy = lazyPage(() => import('../pages/PrivacyPolicy/PrivacyPolicy'))
const PublishingRules = lazyPage(() => import('../pages/PublishingRules/PublishingRules'))
const Terms = lazyPage(() => import('../pages/Terms/Terms'))
const PublishGuide = lazyPage(() => import('../pages/PublishGuide/PublishGuide'))
const BecomeAuthor = lazyPage(() => import('../pages/BecomeAuthor/BecomeAuthor'))
const ComingSoon = lazyPage(() => import('../pages/ComingSoon/ComingSoon'))
const Catalog = lazyPage(() => import('../pages/Catalog/Catalog'))
const Premium = lazyPage(() => import('../pages/Premium/Premium'))
const ProfileSettings = lazyPage(() => import('../pages/Settings/ProfileSettings'))
import CookieConsent from '../components/CookieConsent'
import AnalyticsTracker from '../components/AnalyticsTracker'
import ErrorBoundary from '../components/ErrorBoundary'
import RouteTitle from '../components/RouteTitle'

/**
 * Названия и описания с MangaDex выбираются по языку интерфейса в момент
 * загрузки, поэтому при смене языка страницы с ними открываются заново.
 * Остальные не трогаем: там можно потерять набранный текст или файлы.
 */
const MANGADEX_PAGES = /^\/($|(title|catalog|search|top|updates|library|favorites|history)(\/|$))/

function ByLanguage({ children }: { children: ReactNode }) {
  const { i18n } = useTranslation()
  const { pathname } = useLocation()
  return <Fragment key={MANGADEX_PAGES.test(pathname) ? i18n.resolvedLanguage : 'keep'}>{children}</Fragment>
}

export default function App() {
  return (
    <ErrorBoundary fullPage>
      <BrowserRouter>
      <ByLanguage>
      <Suspense fallback={<div style={{ minHeight: '60vh' }} aria-busy="true" />}>
      <Routes>
        <Route path="/" element={<Home />} />
        <Route path="/title/:titleId" element={MANGADEX_ENABLED ? <TitlePage /> : <Navigate to="/catalog" replace />} />
        <Route path="/title/:titleId/read/:chapterId" element={MANGADEX_ENABLED ? <Reader /> : <Navigate to="/catalog" replace />} />
        <Route path="/search" element={<Search />} />
        <Route path="/catalog" element={<Catalog />} />
        <Route path="/catalog/:type" element={<Catalog />} />
        <Route path="/categories" element={<Categories />} />
        <Route path="/top" element={MANGADEX_ENABLED ? <Top /> : <Navigate to="/catalog" replace />} />
        <Route path="/library" element={<Library />} />
        <Route path="/favorites" element={<Favorites />} />
        <Route path="/history" element={<History />} />
        <Route path="/updates" element={<Updates />} />
        <Route path="/auth" element={<Auth />} />
        <Route path="/forgot-password" element={<ForgotPassword />} />
        <Route path="/reset-password" element={<ResetPassword />} />
        <Route path="/auth/yandex/complete" element={<AuthYandexComplete />} />
        <Route path="/privacy" element={<PrivacyPolicy />} />
        <Route path="/admin" element={<Admin />} />
        <Route
          path="/downloads"
          element={
            <ComingSoon labelKey="nav.downloads" descriptionKey="comingSoon.downloadsDescription" />
          }
        />
        <Route path="/creator" element={<CreatorHome />} />
        <Route path="/creator/new" element={<NewManga />} />
        <Route path="/creator/:mangaId" element={<MangaDetail />} />
        <Route path="/author/:username" element={<AuthorProfile />} />
        <Route path="/originals" element={<OriginalsCatalog />} />
        <Route path="/authors" element={<Authors />} />
        <Route path="/forum" element={<Forum />} />
        <Route path="/forum/:topicId" element={<ForumTopic />} />
        <Route path="/originals/:mangaId" element={<OriginalDetail />} />
        {/* Тот же компонент читалки, что и для MangaDex (/title/.../read/...) —
            параметр называется titleId, а не mangaId, чтобы совпадать с
            useParams в Reader.tsx (см. src/pages/Reader/Reader.tsx). */}
        <Route path="/originals/:titleId/read/:chapterId" element={<Reader />} />
        <Route path="/publishing-rules" element={<PublishingRules />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/publish-guide" element={<PublishGuide />} />
        <Route path="/become-author" element={<BecomeAuthor />} />
        <Route path="/premium" element={<Premium />} />
        <Route path="/wallet" element={<Wallet />} />
        <Route path="/cards" element={<Cards />} />
        <Route path="/settings" element={<ProfileSettings />} />
        <Route path="*" element={<ComingSoon labelKey="comingSoon.notFound" />} />
      </Routes>
      </Suspense>
      </ByLanguage>
      <RouteTitle />
      <AnalyticsTracker />
      <CookieConsent />
      </BrowserRouter>
    </ErrorBoundary>
  )
}

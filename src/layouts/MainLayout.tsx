import type { ReactNode } from 'react'
import Topbar from './Topbar'
import SiteFooter from './SiteFooter'
import MobileTabBar from '../components/MobileTabBar'
import NicknamePrompt from '../components/NicknamePrompt'
import GuestNudge from '../components/GuestNudge'
import Snowfall from '../components/Snowfall'
import BugReportBar from '../components/BugReportBar'
import styles from './MainLayout.module.css'

interface Props {
  children: ReactNode
}

/** Каркас страницы: шапка сверху, контент на всю ширину (контейнер 1320px), подвал; на телефоне — нижняя панель. */
export default function MainLayout({ children }: Props) {
  return (
    <div className={styles.layout}>
      <Snowfall />
      <Topbar />
      <BugReportBar />
      <main className={styles.body}>
        <div className={styles.content}>
          <NicknamePrompt />
          {children}
        </div>
      </main>
      <SiteFooter />
      <MobileTabBar />
      <GuestNudge />
    </div>
  )
}

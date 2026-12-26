import { useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Coins, Send, Sparkles } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import MainLayout from '../../layouts/MainLayout'
import ArtCardModeration from '../../components/ArtCardModeration'
import CardArt from '../../components/CardArt'
import FrameShop from '../../components/FrameShop'
import PackReveal from '../../components/PackReveal'
import { useAuth } from '../../services/auth/AuthContext'
import { buyCard, buyPremium, claimDaily, getWallet, getWalletCatalog, grantCoins, openPack, useWalletEnabled, WalletError } from '../../services/wallet/api'
import type { WalletCatalog, WalletMe } from '../../services/wallet/api'
import { TELEGRAM_URL } from '../../config/links'
import styles from './Wallet.module.css'

export default function Wallet() {
  const { t } = useTranslation()
  const { user } = useAuth()
  const enabled = useWalletEnabled()
  const [catalog, setCatalog] = useState<WalletCatalog | null>(null)
  const [me, setMe] = useState<WalletMe | null>(null)
  const [message, setMessage] = useState<string | null>(null)
  const [newCard, setNewCard] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [login, setLogin] = useState('')
  const [amount, setAmount] = useState('')

  const userId = user?.id
  const reload = useCallback(async () => {
    if (!userId) return setMe(null)
    setMe(await getWallet().catch(() => null))
  }, [userId])

  useEffect(() => {
    if (!enabled) return
    getWalletCatalog().then(setCatalog).catch(() => setCatalog(null))
    reload()
  }, [enabled, reload])

  const coins = (count: number) => t('wallet.coins', { count })
  const errorText = (err: unknown) =>
    err instanceof WalletError ? t(`wallet.errors.${err.code}`, { defaultValue: err.message }) : t('wallet.errors.generic')

  /** Любая трата: спросить, выполнить, перечитать баланс. */
  async function pay(price: number, action: () => Promise<unknown>) {
    if (!window.confirm(t('wallet.confirm', { price: coins(price) }))) return
    setBusy(true)
    setMessage(null)
    try {
      await action()
    } catch (err) {
      setMessage(errorText(err))
    }
    await reload()
    setBusy(false)
  }

  /** Действие без траты монет (или бесплатное): выполнить и перечитать. */
  async function run(action: () => Promise<unknown>) {
    setBusy(true)
    setMessage(null)
    try {
      await action()
    } catch (err) {
      setMessage(errorText(err))
    }
    await reload()
    setBusy(false)
  }

  async function handleGrant(e: FormEvent) {
    e.preventDefault()
    setMessage(null)
    try {
      const res = await grantCoins(login.trim(), Number(amount))
      setMessage(t('wallet.adminDone', { name: res.name, balance: res.balance }))
      setAmount('')
      await reload()
    } catch (err) {
      setMessage(errorText(err))
    }
  }

  if (enabled !== true) {
    return (
      <MainLayout>
        <p className={styles.message}>{enabled === null ? t('common.loading') : t('wallet.off')}</p>
      </MainLayout>
    )
  }

  const owned = new Set(me?.cards ?? [])
  const revealed = newCard ? catalog?.cards.find((c) => c.id === newCard) : undefined
  const balance = me?.balance ?? 0

  return (
    <MainLayout>
      <div className={styles.page}>
        <div className={styles.balance}>
          <h1>{t('wallet.title')}</h1>
          {user ? (
            <div className={styles.amounts}>
              <span className={styles.amount} title={t('wallet.balance') ?? ''}>
                <Coins size={26} /> {balance}
              </span>
              <span className={`${styles.amount} ${styles.sparks}`} title={t('wallet.sparks') ?? ''}>
                <Sparkles size={24} /> {me?.sparks ?? 0}
              </span>
            </div>
          ) : (
            <Link to="/auth" className={styles.link}>
              {t('wallet.login')}
            </Link>
          )}
        </div>

        {message && (
          <p className={styles.message} role="status">
            {message}
          </p>
        )}

        {catalog && me && (
          <section className={styles.section}>
            <h2>{t('wallet.dailyHeading')}</h2>
            <p className={styles.note}>{t('wallet.sparksHint')}</p>
            <ol className={styles.days}>
              {catalog.dailyRewards.map((reward, i) => {
                const day = ((me.daily.streak - 1) % catalog.dailyRewards.length) + 1
                const done = me.daily.streak > 0 && (i + 1 < day || (i + 1 === day && !me.daily.available))
                const current = me.daily.available && i + 1 === day
                return (
                  <li key={i} className={`${done ? styles.dayDone : ''} ${current ? styles.dayCurrent : ''}`}>
                    <span>{i + 1}</span>
                    <strong>+{reward}</strong>
                  </li>
                )
              })}
            </ol>
            <button
              type="button"
              className={styles.button}
              disabled={busy || !me.daily.available}
              onClick={async () => {
                setBusy(true)
                setMessage(null)
                try {
                  await claimDaily()
                } catch (err) {
                  setMessage(errorText(err))
                }
                await reload()
                setBusy(false)
              }}
            >
              {me.daily.available ? t('wallet.dailyClaim') : t('wallet.dailyDone')}
            </button>
          </section>
        )}

        {catalog && (
          <>
            <section className={styles.section}>
              <h2>{t('wallet.topupHeading')}</h2>
              {!catalog.paymentsReady && <p className={styles.note}>{t('wallet.paymentsOff')}</p>}
              <div className={styles.tiles}>
                {catalog.topupPacks.map((p) => (
                  <div key={p.id} className={styles.tile}>
                    <strong>
                      <Coins size={16} /> {p.coins}
                    </strong>
                    {p.bonus > 0 && <span>{t('wallet.bonus', { bonus: p.bonus })}</span>}
                    <button type="button" className={styles.button} disabled>
                      {t('wallet.soon')}
                    </button>
                  </div>
                ))}
              </div>
            </section>

            <section className={styles.section}>
              <h2>{t('wallet.premiumHeading')}</h2>
              <p className={styles.note}>
                <Link to="/premium" className={styles.link}>
                  {t('wallet.premiumAbout')}
                </Link>
              </p>
              <div className={styles.tiles}>
                {catalog.premiumPlans.map((p) => (
                  <div key={p.id} className={styles.tile}>
                    <strong>{t('wallet.premiumDays', { count: p.days })}</strong>
                    <button
                      type="button"
                      className={styles.button}
                      disabled={!user || busy || balance < p.coins}
                      onClick={() => pay(p.coins, () => buyPremium(p.id))}
                    >
                      {t('wallet.buyFor', { price: coins(p.coins) })}
                    </button>
                  </div>
                ))}
              </div>
            </section>

            <section className={styles.section}>
              <h2>{t('wallet.framesHeading')}</h2>
              <p className={styles.note}>{t('wallet.framesHint')}</p>
              <FrameShop me={me} name={user?.name ?? 'MangaGreen'} avatarUrl={user?.avatarUrl ?? null} price={catalog.framePrice} busy={busy} pay={pay} run={run} />
            </section>

            <section className={styles.section}>
              <h2>{t('wallet.cardsHeading')}</h2>
              <p className={styles.note}>{t('wallet.cardsProgress', { owned: owned.size, total: catalog.cards.length })}</p>
              <div className={styles.pack}>
                <button
                  type="button"
                  className={styles.button}
                  disabled={!user || busy || balance < catalog.packPrice || owned.size >= catalog.cards.length}
                  onClick={() => pay(catalog.packPrice, async () => setNewCard((await openPack()).cardId))}
                >
                  {t('wallet.packButton', { price: coins(catalog.packPrice) })}
                </button>
                <p className={styles.note}>{t('wallet.packOdds', catalog.packOdds)}</p>
                <button
                  type="button"
                  className={`${styles.button} ${styles.sparkButton}`}
                  disabled={!user || busy || (me?.sparks ?? 0) < catalog.sparkPackPrice || owned.size >= catalog.cards.length}
                  onClick={async () => {
                    setBusy(true)
                    setMessage(null)
                    try {
                      setNewCard((await openPack('sparks')).cardId)
                    } catch (err) {
                      setMessage(errorText(err))
                    }
                    await reload()
                    setBusy(false)
                  }}
                >
                  <Sparkles size={14} /> {t('wallet.sparkPack', { price: catalog.sparkPackPrice })}
                </button>
                <p className={styles.note}>{t('wallet.packOdds', catalog.sparkPackOdds)}</p>
              </div>
              {revealed && <PackReveal id={revealed.id} rarity={revealed.rarity} name={t(`wallet.cardNames.${revealed.id}`)} onClose={() => setNewCard(null)} />}
              <div className={styles.cards}>
                {catalog.cards.map((c) => (
                  <div key={c.id} className={styles.card}>
                    <CardArt id={c.id} rarity={c.rarity} name={t(`wallet.cardNames.${c.id}`)} dimmed={!owned.has(c.id)} />
                    <span>{t(`wallet.rarity.${c.rarity}`)}</span>
                    {owned.has(c.id) ? (
                      <span>{t('wallet.owned')}</span>
                    ) : (
                      <button
                        type="button"
                        className={styles.button}
                        disabled={!user || busy || balance < c.price}
                        onClick={() => pay(c.price, () => buyCard(c.id))}
                        aria-label={t('wallet.buyFor', { price: coins(c.price) }) ?? ''}
                      >
                        <Coins size={13} /> {c.price}
                      </button>
                    )}
                  </div>
                ))}
              </div>
            </section>
          </>
        )}

        {me && (
          <section className={styles.section}>
            <h2>{t('wallet.historyHeading')}</h2>
            {me.transactions.length === 0 ? (
              <p className={styles.note}>{t('wallet.historyEmpty')}</p>
            ) : (
              <ul className={styles.history}>
                {me.transactions.map((tx) => (
                  <li key={tx.id}>
                    <span>{t(`wallet.kind.${tx.kind}`, { defaultValue: tx.kind })}</span>
                    <time>{new Date(tx.createdAt).toLocaleDateString()}</time>
                    <span className={tx.amount > 0 ? styles.plus : styles.minus}>{tx.amount > 0 ? `+${tx.amount}` : tx.amount}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        )}

        <Link to="/cards" className={styles.link}>
          {t('artcards.pageTitle')}
        </Link>

        <a className={styles.link} href={TELEGRAM_URL} target="_blank" rel="noopener noreferrer">
          <Send size={14} /> {t('wallet.telegram')}
        </a>

        {user?.isAdmin && (
          <section className={styles.section}>
            <h2>{t('artcards.moderation')}</h2>
            <ArtCardModeration />
          </section>
        )}

        {user?.isAdmin && (
          <section className={styles.section}>
            <h2>{t('wallet.adminHeading')}</h2>
            <form className={styles.form} onSubmit={handleGrant}>
              <input value={login} onChange={(e) => setLogin(e.target.value)} placeholder={t('wallet.adminLogin') ?? ''} required />
              <input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder={t('wallet.adminAmount') ?? ''} required />
              <button type="submit" className={styles.button}>
                {t('wallet.adminGrant')}
              </button>
            </form>
          </section>
        )}
      </div>
    </MainLayout>
  )
}

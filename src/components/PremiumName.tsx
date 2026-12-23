import PremiumBadge from './PremiumBadge'
import { premiumNameClass, accentVars } from '../constants/premium'

interface Props {
  name: string
  author: { isPremium?: boolean; accentColor?: string | null; avatarFrame?: string | null }
  badgeSize?: number
  className?: string
}

/**
 * Ник с Premium-оформлением: акцентный цвет и корона. Нужен в списках и блоках,
 * где раньше был только голый текст (форум, главная). Сервер уже отдаёт цвет
 * и isPremium только пока Premium активен, поэтому тут отдельная проверка не нужна.
 */
export default function PremiumName({ name, author, badgeSize = 12, className }: Props) {
  const accent = author.isPremium ? author.accentColor : null
  return (
    <>
      <span className={`${className ?? ''} ${author.isPremium ? premiumNameClass(author.avatarFrame, accent) : ''}`} style={accentVars(accent)}>
        {name}
      </span>
      {author.isPremium && <PremiumBadge size={badgeSize} />}
    </>
  )
}

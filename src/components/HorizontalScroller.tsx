import { useEffect, useRef, useState, Children } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { useTranslation } from 'react-i18next'
import styles from './HorizontalScroller.module.css'

/**
 * Один скроллящийся ряд карточек со стрелками по бокам — та же стрелочная
 * логика/стиль, что и у карусели "Популярное" (см. HeroBanner.module.css,
 * .navButton/.navPrev/.navNext/.navHidden — стили здесь намеренно
 * продублированы 1:1, не шарятся между CSS-модулями разных компонентов).
 * В отличие от HeroBanner (постраничная пагинация состоянием), здесь
 * обычный нативный горизонтальный скролл — стрелки просто прокручивают
 * контейнер (scrollBy), а не переключают "страницы" данных. На тач-экранах
 * стрелки скрыты (см. CSS, hover:hover and pointer:fine) — там прокрутка
 * свайпом, стрелки были бы лишним элементом поверх него.
 */
export default function HorizontalScroller({ children, itemWidth }: { children: React.ReactNode; itemWidth?: number }) {
  const { t } = useTranslation()
  const scrollerRef = useRef<HTMLDivElement>(null)
  const [canScrollLeft, setCanScrollLeft] = useState(false)
  const [canScrollRight, setCanScrollRight] = useState(false)
  const [dragging, setDragging] = useState(false)
  // Перетаскивание зажатой мышкой (тач и так листается свайпом, его не трогаем).
  const drag = useRef({ active: false, moved: false, startX: 0, startLeft: 0, pointerId: 0 })

  function onPointerDown(e: React.PointerEvent<HTMLDivElement>) {
    if (e.pointerType !== 'mouse' || e.button !== 0) return
    const el = scrollerRef.current
    if (!el) return
    drag.current = { active: true, moved: false, startX: e.clientX, startLeft: el.scrollLeft, pointerId: e.pointerId }
  }

  function onPointerMove(e: React.PointerEvent<HTMLDivElement>) {
    const d = drag.current
    const el = scrollerRef.current
    if (!d.active || !el) return
    const dx = e.clientX - d.startX
    if (!d.moved && Math.abs(dx) < 6) return
    if (!d.moved) {
      d.moved = true
      setDragging(true)
      el.setPointerCapture(d.pointerId)
    }
    el.scrollLeft = d.startLeft - dx
  }

  function endDrag() {
    const d = drag.current
    if (!d.active) return
    d.active = false
    if (d.moved) {
      setDragging(false)
      scrollerRef.current?.releasePointerCapture?.(d.pointerId)
    }
  }

  // После перетаскивания браузер шлёт click по карточке под курсором: гасим его, иначе лента случайно откроет работу.
  function onClickCapture(e: React.MouseEvent) {
    if (drag.current.moved) {
      e.preventDefault()
      e.stopPropagation()
      drag.current.moved = false
    }
  }

  function updateArrows() {
    const el = scrollerRef.current
    if (!el) return
    setCanScrollLeft(el.scrollLeft > 4)
    setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 4)
  }

  useEffect(() => {
    const el = scrollerRef.current
    if (!el) return
    updateArrows()
    el.addEventListener('scroll', updateArrows, { passive: true })
    const resizeObserver = new ResizeObserver(updateArrows)
    resizeObserver.observe(el)
    return () => {
      el.removeEventListener('scroll', updateArrows)
      resizeObserver.disconnect()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Children.count(children)])

  function scrollByScreen(direction: 1 | -1) {
    const el = scrollerRef.current
    if (!el) return
    el.scrollBy({ left: direction * el.clientWidth * 0.9, behavior: 'smooth' })
  }

  return (
    <div className={styles.wrap}>
      <button
        type="button"
        className={`${styles.navButton} ${styles.navPrev} ${!canScrollLeft ? styles.navHidden : ''}`}
        aria-label={t('a11y.previous') ?? ''}
        onClick={() => scrollByScreen(-1)}
      >
        <ChevronLeft size={20} />
      </button>
      <div
        className={`${styles.scroller} ${dragging ? styles.dragging : ''}`}
        ref={scrollerRef}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={endDrag}
        onPointerCancel={endDrag}
        onClickCapture={onClickCapture}
        onDragStart={(e) => e.preventDefault()}
      >
        {Children.map(children, (child) => (
          <div className={styles.item} style={itemWidth ? { flexBasis: itemWidth } : undefined}>
            {child}
          </div>
        ))}
      </div>
      <button
        type="button"
        className={`${styles.navButton} ${styles.navNext} ${!canScrollRight ? styles.navHidden : ''}`}
        aria-label={t('a11y.next') ?? ''}
        onClick={() => scrollByScreen(1)}
      >
        <ChevronRight size={20} />
      </button>
    </div>
  )
}

/**
 * Маленькие числа посетителям не показываем: «3 просмотра» выглядит как пустой
 * сайт и отпугивает. Сами счётчики не меняются, автор видит настоящие цифры в
 * кабинете и на своих страницах.
 */
const MIN_PUBLIC_VIEWS = 100
const MIN_PUBLIC_LIKES = 5
/** Сколько дней работа считается новой. */
const FRESH_DAYS = 30

export const showViews = (views: number) => views >= MIN_PUBLIC_VIEWS
export const showLikes = (likes: number) => likes >= MIN_PUBLIC_LIKES

export function isFresh(createdAt: string | undefined): boolean {
  return !!createdAt && Date.now() - Date.parse(createdAt) < FRESH_DAYS * 86_400_000
}

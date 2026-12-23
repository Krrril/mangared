/**
 * Условная марка VK: синий круг с буквами «VK». Как и YandexMark, это не
 * официальный ассет, а простой узнаваемый значок (чужой брендовый SVG не берём).
 */
export default function VkMark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 18 18" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
      <circle cx="9" cy="9" r="9" fill="#0077FF" />
      <text x="9" y="12.4" textAnchor="middle" fontFamily="Arial, sans-serif" fontWeight="700" fontSize="8.6" fill="#fff">
        VK
      </text>
    </svg>
  )
}

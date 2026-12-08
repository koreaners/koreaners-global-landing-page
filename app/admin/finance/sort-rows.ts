/** 정렬 키(앞에 -면 내림차순)로 행 정렬. 빈 값은 항상 끝. s는 주소 값이라 문자열이 아니거나(?s=a&s=b) get에 없는 키(__proto__ 등)면 그대로 */
export function sortRows<T>(rows: T[], s: unknown, get: Record<string, (x: T) => string | number | null | undefined>) {
  const k = typeof s === 'string' ? s.replace('-', '') : ''
  const f = Object.hasOwn(get, k) ? get[k] : undefined
  if (!f) return rows
  const dir = typeof s === 'string' && s.startsWith('-') ? -1 : 1
  return [...rows].sort((a, b) => {
    const x = f(a)
    const y = f(b)
    if (x == null || x === '') return y == null || y === '' ? 0 : 1
    if (y == null || y === '') return -1
    return (typeof x === 'number' && typeof y === 'number' ? x - y : String(x).localeCompare(String(y), 'ko', { numeric: true })) * dir
  })
}

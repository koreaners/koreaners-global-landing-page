// 어드민 역할별 접근 판정(proxy.ts가 씀). 점검: node lib/admin-gate.check.mjs
// 역할은 서버 전용 app_metadata.role. admin 전체, exec 재무(근태 편집자는 근태도), PINNED 역할은 재무 탭 하나만.
// 탭 고정은 app/admin/finance/page.tsx가 역할로 함(주소의 tab 값은 여기서 믿지 않음).

/** 재무 페이지의 탭 하나만 보는 역할 → 그 탭. receivables 미수(경영지원), creator_finance 크리에이터(영업). 'creator'는 스타라이트 역할이라 다른 이름 */
export const PINNED: Record<string, string> = { receivables: 'receivables', creator_finance: 'creators' }
export const pinnedTab = (role: string | undefined) => (role && Object.hasOwn(PINNED, role) ? PINNED[role] : null)

/** 탭 고정 역할이 재무 탭 밖에서 더 들어가는 페이지. creator_finance(영업, PM)는 견적 계산기(인혁 261216 결정 5: 화면은 구간 기준 견적과 최저가만, 페이지가 역할로 가림) */
export const EXTRA: Record<string, string[]> = { creator_finance: ['/admin/quote'] }

/** 역할별 첫 화면. 여기 없는 역할(미설정 포함)은 어드민에 못 들어옴 */
export const HOME: Record<string, string> = {
  admin: '/admin',
  exec: '/admin/finance',
  ...Object.fromEntries(Object.entries(PINNED).map(([r, t]) => [r, `/admin/finance?tab=${t}`])),
}

/** 로그인한 계정이 pathname에 들어갈 수 있으면 null, 아니면 보낼 주소. 모르는 역할은 로그인 화면(거부) */
export function gate(role: string | undefined, pathname: string, attendanceEditor = false): string | null {
  if (role === 'admin') return null
  if (role === 'exec') {
    const ok = pathname.startsWith('/admin/finance') || (attendanceEditor && pathname.startsWith('/admin/attendance'))
    return ok ? null : HOME.exec
  }
  if (pinnedTab(role)) return pathname === '/admin/finance' || (EXTRA[role!] ?? []).includes(pathname) ? null : HOME[role!]
  return '/admin/login?denied=1'
}

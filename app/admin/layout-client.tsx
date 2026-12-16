'use client'

import { Suspense, useEffect, useRef, useState } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'
import { LogOut, ExternalLink, LayoutDashboard, CalendarDays, Briefcase, Users, UserCog, ListChecks, TrendingUp, Target, Banknote, Calculator, Clock, HandCoins, SlidersHorizontal, Sun, Moon } from 'lucide-react'
import type { LucideIcon } from 'lucide-react'
import Link from 'next/link'
import { gate, pinnedTab } from '@/lib/admin-gate'

// 사이드바 섹션(인혁 261204 재편). 키가 '/'로 시작하면 별도 페이지, 아니면 /admin/finance 의 tab 쿼리. 고른 연도(y), 월(m), 집계 기준(b)은 메뉴를 옮겨도 유지
type Item = readonly [string, string, LucideIcon]
const NAV: readonly (readonly [string, readonly Item[]])[] = [
  ['경영', [['summary', '개요', LayoutDashboard], ['funnel', '하이라키', TrendingUp], ['teams', '팀별 관리지표', Target]]],
  ['재무', [['calendar', '자금 캘린더', CalendarDays], ['/admin/payouts', '정산 마스터', Banknote], ['/admin/quote', '견적 계산기', Calculator], ['/admin/margin', '마진 시뮬레이터', SlidersHorizontal]]],
  ['운영', [['contracts', '안건', Briefcase], ['creators', '크리에이터', Users], ['owners', '캐파와 담당', UserCog]]],
  ['인사', [['/admin/attendance', '근태', Clock]]],
]

const item = (active: boolean) =>
  `flex shrink-0 items-center gap-2.5 rounded-md px-3 py-2 text-sm transition-colors ${
    active ? 'bg-neutral-800/70 text-neutral-50' : 'text-neutral-400 hover:bg-neutral-900 hover:text-neutral-200'
  }`

function Nav({ onSignOut, role, editor, theme, onTheme }: { onSignOut: () => void; role?: string; editor?: boolean; theme: Theme; onTheme: () => void }) {
  const pathname = usePathname()
  const sp = useSearchParams()
  const inFinance = pathname.startsWith('/admin/finance')
  const pin = pinnedTab(role)
  const tab = sp.get('tab') ?? 'summary'
  // 좁은 화면 가로 메뉴에서 현재 페이지가 밖에 있으면 보이게. 메뉴가 가로로 넘칠 때만(세로 사이드바에서 부르면 낮은 창에서 껍데기 전체가 밀려 올라감)
  const ref = useRef<HTMLElement>(null)
  useEffect(() => {
    const n = ref.current
    if (n && n.scrollWidth > n.clientWidth) n.querySelector('[aria-current=page]')?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [pathname, tab])
  const href = (k: string) => {
    const s = new URLSearchParams({ tab: k })
    for (const key of ['y', 'm', 'b']) {
      const v = inFinance ? sp.get(key) : null
      if (v) s.set(key, v)
    }
    return `/admin/finance?${s}`
  }
  const link = ([k, label, Icon]: Item) => {
    const page = k.startsWith('/')
    const active = page ? pathname.startsWith(k) : inFinance && (tab === k || (k === 'contracts' && tab === 'ongoing'))
    return (
      <Link key={k} href={page ? k : href(k)} aria-current={active ? 'page' : undefined} className={item(active)}>
        <Icon className="h-4 w-4" />
        {label}
      </Link>
    )
  }
  return (
    <nav ref={ref} className="flex gap-1 overflow-x-auto md:flex-1 md:flex-col md:overflow-visible">
      {/* 탭 고정 역할(미수, 크리에이터)은 그 탭만 들어갈 수 있어 메뉴도 그것만 */}
      {pin ? (<>
        <p className="hidden px-3 pb-1 pt-2 text-xs text-neutral-600 md:block">{pin === 'receivables' ? '재무' : '운영'}</p>
        <Link href={`/admin/finance?tab=${pin}`} className={item(inFinance)}>
          {pin === 'receivables' ? <HandCoins className="h-4 w-4" /> : <Users className="h-4 w-4" />}
          {pin === 'receivables' ? '미수' : '크리에이터'}
        </Link>
        {gate(role, '/admin/quote') === null && link(['/admin/quote', '견적 계산기', Calculator])}
      </>) : NAV.map(([name, items], i) => {
        // 역할로 들어갈 수 없는 페이지는 메뉴에서도 뺌(판정은 proxy와 같은 gate). 다 빠진 섹션은 이름표까지 안 그림
        const shown = items.filter(([k]) => !k.startsWith('/') || gate(role, k, editor) === null)
        return shown.length > 0 && (
          <div key={name} className="contents">
            <p className={`hidden px-3 pb-1 ${i ? 'pt-4' : 'pt-2'} text-xs text-neutral-600 md:block`}>{name}</p>
            {shown.map(link)}
          </div>
        )
      })}
      <div className="flex gap-1 md:mt-auto md:flex-col md:border-t md:border-neutral-800 md:pt-3">
        {/* 기준은 집계 방식 설명이라 매일 여는 메뉴 아래, 도구 줄 맨 위 */}
        {!pin && link(['basis', '기준', ListChecks])}
        <button onClick={onTheme} className={item(false)}>
          {theme === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4" />}
          {theme === 'light' ? '다크 모드' : '라이트 모드'}
        </button>
        <Link href="/" target="_blank" className={item(false)}>
          <ExternalLink className="h-4 w-4" />
          사이트
        </Link>
        <button onClick={onSignOut} className={item(false)}>
          <LogOut className="h-4 w-4" />
          로그아웃
        </button>
      </div>
    </nav>
  )
}

type Theme = 'light' | 'dark'

export function AdminLayoutClient({ children, role, editor, theme: initial = 'dark' }: { children: React.ReactNode; role?: string; editor?: boolean; theme?: Theme }) {
  const pathname = usePathname()
  const router = useRouter()
  const [theme, setTheme] = useState<Theme>(initial)
  const toggle = () => {
    const next = theme === 'light' ? 'dark' : 'light'
    setTheme(next)
    document.cookie = `admin-theme=${next}; path=/admin; max-age=31536000; samesite=lax`
  }
  if (pathname === '/admin/login') {
    return <>{children}</>
  }

  const handleSignOut = async () => {
    await supabase.auth.signOut()
    router.push('/admin/login')
  }

  return (
    // 전역 css의 html, body overflow-x: hidden 때문에 sticky가 안 먹어, 화면 높이 껍데기 안에서 main만 스크롤
    <div data-admin data-theme={theme} className="flex h-dvh flex-col overflow-hidden bg-neutral-950 md:flex-row">
      <aside className="z-50 flex shrink-0 flex-col gap-3 border-b border-neutral-800 bg-neutral-950 px-3 py-3 md:w-48 md:border-b-0 2xl:w-56 md:border-r md:py-5">
        <Link href="/admin" className="px-3 text-sm font-semibold text-neutral-50">
          KOREANERS
        </Link>
        <Suspense>
          <Nav onSignOut={handleSignOut} role={role} editor={editor} theme={theme} onTheme={toggle} />
        </Suspense>
      </aside>
      <main className="min-w-0 flex-1 overflow-y-auto px-4 py-8 sm:px-6 2xl:px-8">
        <div className="mx-auto max-w-7xl">{children}</div>
      </main>
    </div>
  )
}

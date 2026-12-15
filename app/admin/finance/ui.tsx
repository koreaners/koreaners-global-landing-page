import Link from 'next/link'
import { ArrowRight, Info as InfoIcon } from 'lucide-react'
import { CleanForm } from './auto-form'
import { FitBox } from './fit-box'
import { AutoSort, SortBody, SortHead } from './auto-sort'
import { Children, Fragment } from 'react'
import { sentences } from './text'
import type { Currency, Payout } from '@/lib/finance/model'

// 재무 대시보드(/admin/finance)와 정산 마스터(/admin/payouts)가 함께 쓰는 표, 칸, 금액 글

export const won = (n: number | null | undefined) => (n == null ? '-' : `${Math.round(n).toLocaleString('ko-KR')}원`)
// 1만 원 이상은 늘 만원 단위(1억이 넘어도 「10,300만원」). 한 칸 안에 억원과 만원이 섞여 크기 비교가 어렵던 문제(261116 감사)
export const won2 = (n: number) => (Math.abs(n) >= 1e4 ? `${Math.round(n / 1e4).toLocaleString('ko-KR')}만원` : won(n))
// 개요 큰 숫자만(인혁 261130 가독성): 1억 이상은 소수 한 자리 억(예: 1.5억), 아래는 won2. 표와 막대 목록은 won2 그대로
export const eok = (n: number) => (Math.abs(n) >= 1e8 ? `${(n / 1e8).toFixed(1)}억` : won2(n))
// 월 매출 목표·실적은 소수 두 자리(주간 보고서 목표와 같은 자릿수로 읽히게). 매출 바텀업 패널 안에서 같은 금액이 한 형식으로 나오게 함께 씀
export const eok2 = (n: number) => (Math.abs(n) >= 1e8 ? `${(n / 1e8).toFixed(2)}억` : won2(n))
// 표 링크: 강조색 대신 밝은 중립색, 마우스를 올리면 밑줄(261116 감사: 행마다 하늘색 링크가 깔려 강조가 묻힘). 강조색은 선택된 행, 날에만
export const LINK = 'text-neutral-100 underline-offset-2 hover:underline'
// 날짜, 시각 표기 한 벌(261116 감사: 한 줄에 「2026-11-09」와 「2026. 11. 16. 오전 7:01」이 섞임). 날짜는 2026-11-16, 시각은 2026-11-16 07:01, 모두 KST
export const at = (t: string | number | Date) => new Date(new Date(t).getTime() + 9 * 3_600_000).toISOString().slice(0, 16).replace('T', ' ')
/** 화면 머리의 갱신 시각. 캐시는 낡은 값을 먼저 띄우고 뒤에서 노션을 다시 읽어서(lib/finance/data.ts), 10분 넘은 값이면 노란 글씨로 알림(인혁 261123: 3일 전 값인 줄 모르고 봄) */
export function Fetched({ t }: { t: string }) {
  const min = (Date.now() - Date.parse(t)) / 60_000
  const ago = min >= 1440 ? `${Math.floor(min / 1440)}일` : min >= 60 ? `${Math.floor(min / 60)}시간` : `${Math.floor(min)}분`
  return (
    <span className={`inline-flex items-center gap-1 text-xs ${min > 10 ? 'text-amber-400' : 'whitespace-nowrap text-neutral-500'}`}>
      {at(t)} 갱신{min > 10 && `: ${ago} 전 값, 지금 다시 읽는 중이라 1분쯤 뒤 새로고침하면 최신`}
      <Info text={'열 때 5분 넘은 값이면 그 값을 먼저 띄우고 뒤에서 노션을 다시 읽습니다.\n새로고침 버튼은 바로 다시 읽습니다.'} align="right" />
    </span>
  )
}
export const orig = (p: Payout) => (p.amount == null ? '-' : `${p.amount.toLocaleString('ko-KR')} ${p.currency ?? '통화 미상'}`)

export const CUR_NAME: Record<Currency, string> = { KRW: '원화', JPY: '엔화', USD: '달러', CNY: '위안' }
export const CURS = Object.keys(CUR_NAME) as Currency[]

export const td = 'whitespace-nowrap px-1.5 2xl:px-2 py-2 text-right tabular-nums'
export const tdl = 'px-1.5 2xl:px-2 py-2 text-left'

export function Card({ label, value, note }: { label: string; value: string; note?: string }) {
  return (
    <div className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
      <p className="text-xs text-neutral-500">{label}</p>
      <p className="mt-1 text-lg font-semibold text-neutral-50">{value}</p>
      {note && <p className="mt-1 text-xs text-neutral-500">{note}</p>}
    </div>
  )
}

/** 표 아래 설명: 한 줄에 사실 하나씩 불렛(인혁 261125: 줄글 벽 금지). className으로 색을 바꿈 */
export function Notes({ items, className = 'text-neutral-500' }: { items: React.ReactNode[]; className?: string }) {
  return <ul className={`list-disc space-y-0.5 pl-4 text-xs marker:text-neutral-600 ${className}`}>{items.filter(Boolean).map((x, i) => <li key={i}>{x}</li>)}</ul>
}

/** 설명 툴팁: 원 안 i 아이콘에 마우스를 올리거나(키보드, 모바일은 눌러서 포커스) 설명을 띄움. align은 말풍선이 붙는 쪽(오른쪽 정렬 칸은 right).
 * 640px 미만에서는 늘 화면 아래 고정(가로 스크롤 상자 안 아이콘은 말풍선이 상자 밖으로 잘리고, 가운데 정렬은 화면 밖으로 밀림) */
export function Info({ text, align = 'left', up, tone = 'text-neutral-500' }: { text: string; align?: 'left' | 'right' | 'center'; up?: boolean; tone?: string }) {
  return (
    <span tabIndex={0} aria-label={text} className={`group relative inline-flex shrink-0 cursor-help align-middle ${tone} outline-none hover:text-neutral-200 focus:text-neutral-200`}>
      <InfoIcon className="h-3.5 w-3.5" aria-hidden />
      <span aria-hidden className={`pointer-events-none invisible absolute z-30 w-80 max-w-[calc(100vw-2rem)] ${up ? 'bottom-full mb-1.5' : 'top-full mt-1.5'} whitespace-pre-line break-keep rounded-lg border border-neutral-600 bg-neutral-950 px-3.5 py-3 text-left text-[13px] font-normal leading-relaxed text-neutral-100 opacity-0 shadow-xl shadow-black/60 transition-opacity group-hover:visible group-hover:opacity-100 group-focus:visible group-focus:opacity-100 ${align === 'right' ? 'right-0' : align === 'center' ? 'left-1/2 -translate-x-1/2' : 'left-0'} max-sm:fixed max-sm:top-auto max-sm:right-4 max-sm:bottom-4 max-sm:left-4 max-sm:w-auto max-sm:max-w-none max-sm:translate-x-0 max-sm:my-0`}>
        <TipBody text={text} />
      </span>
    </span>
  )
}

// 툴팁 본문: 「정의: …」처럼 이름표가 붙은 줄은 이름표를 작은 머리글로 떼고 구분선, 문장마다 줄을 나눔(인혁 261123: 한 덩어리 문단이 읽기 힘듦)
// 문장이 둘 이상이면 문장마다 불렛(인혁 261125: 줄글 대신 불렛)
function TipBody({ text }: { text: string }) {
  const lines = text.split('\n').filter((l) => l.trim()).map((l) => {
    const m = /^([가-힣A-Za-z][^:[\]]{0,9}):\s+(.+)$/.exec(l)
    return { head: m?.[1], parts: sentences(m ? m[2] : l) }
  })
  const dot = lines.reduce((n, x) => n + x.parts.length, 0) > 1
  return lines.map(({ head, parts }, i) => (
    <span key={i} className={`block ${i ? (head ? 'mt-2.5 border-t border-neutral-800 pt-2.5' : 'mt-1') : ''}`}>
      {head && <span className="mb-1 block text-[11px] font-semibold tracking-wide text-neutral-400">{head}</span>}
      {parts.map((s, j) => (
        <span key={j} className={`${dot ? 'flex gap-1.5' : 'block'} ${j ? 'mt-1' : ''}`}>
          {dot && <span aria-hidden className="text-neutral-500">•</span>}
          <span>{s}</span>
        </span>
      ))}
    </span>
  ))
}

export type Sort = { keys: (string | null)[]; cur: string; href: (s: string) => string }

/** 표. cols를 주면 칸 폭 고정(table-fixed, 위아래로 쌓인 같은 구성의 표끼리 칸 위치를 맞춤), sort를 주면 머리글을 눌러 정렬(같은 칸을 다시 누르면 반대로), tall이면 화면 높이 안에서 스크롤하고 머리글 고정(높이는 표가 화면 아래로 넘치지 않게 화면 높이에서 머리 부분을 뺀 값), tips는 머리글 옆 ⓘ 설명(칸 이름은 정렬, 설명은 아이콘으로 나눔), foot은 표 아래 합계 줄, groups는 머리글 위 칸 묶음 이름과 칸 수,
 * pin이면 640px 이상에서 상자 가로 스크롤을 풀어 머리글이 페이지(main) 스크롤에 붙음, 칸이 적어 넘치지 않는 표만 */
export function Table({ head, left = 1, sort, tall, pin, tips, foot, groups, cols, children }: { head: string[]; left?: number; cols?: string[]; sort?: Sort; tall?: boolean; pin?: boolean; tips?: (string | undefined)[]; foot?: React.ReactNode; groups?: [string, number][]; children: React.ReactNode }) {
  const Box = tall ? FitBox : 'div'
  // sort가 없으면 화면 안 정렬(auto-sort.tsx): 모든 표는 머리글을 눌러 정렬할 수 있어야 함(인혁 261125)
  const Wrap = sort ? Fragment : AutoSort
  const cur = typeof sort?.cur === 'string' ? sort.cur : '' // 주소 값이라 배열(?s=a&s=b)이 올 수 있음(정산 마스터는 sp.s를 그대로 넘김)
  // 칸 묶음 구분(인혁 261215 「수익성, 지급 현황이 한눈에 갈라져 보이게」): 묶음 경계에 세로선, 이름 있는 묶음을 하나 걸러 옅은 바탕(머리글은 칸마다, 본문은 colgroup)
  const spans = groups?.map(([, n], i) => ({ n, i, from: groups.slice(0, i).reduce((a, [, m]) => a + m, 0) }))
  const tint = (i: number) => i % 2 === 0 && !!groups?.[i]?.[0]
  const grpOf = (c: number) => spans?.find((x) => c >= x.from && c < x.from + x.n)
  const edge = 'inset 1px 0 0 var(--color-neutral-700)'
  return (
    <Wrap>
    <Box className={`tbl ${pin ? 'max-sm:overflow-auto' : 'overflow-auto'} rounded-xl border border-neutral-800 bg-neutral-900 ${tall ? 'sm:max-h-[calc(100dvh-16rem)]' : ''}`}>
      {/* 좁은 화면에선 칸 수 × 6rem 아래로 줄이지 않고 가로 스크롤(칸이 찌그러져 숫자, 날짜가 여러 줄로 꺾이던 것). cols가 있으면 칸 폭 합(auto는 10rem) */}
      <table style={{ '--tmin': cols ? `calc(${cols.map((w) => (w === 'auto' ? '10rem' : w)).join(' + ')})` : `${head.length * 6}rem` } as React.CSSProperties} className={`w-full max-sm:min-w-(--tmin) ${cols ? 'table-fixed' : ''} text-[13px] 2xl:text-sm [&_tbody_td:first-child]:sticky [&_tbody_td:first-child]:left-0 [&_tbody_td:first-child]:bg-neutral-900 [&_thead_th:first-child]:sticky [&_thead_th:first-child]:left-0 [&_thead_th:first-child]:z-20 [&_thead_th:first-child]:bg-neutral-900`}>
        {cols && <colgroup>{cols.map((w, i) => <col key={i} style={{ width: w }} />)}</colgroup>}
        {!cols && spans?.map((x) => <colgroup key={x.i} span={x.n} className={`${x.i ? 'border-l border-neutral-700' : ''} ${tint(x.i) ? 'bg-neutral-800/35' : ''}`} />)}
        {/* pin: main의 위 여백(py-8)만큼 올려 붙여야 머리글 위로 행이 비치지 않음 */}
        <thead className={`sticky top-0 ${pin ? 'sm:-top-8' : ''} z-10 bg-neutral-900 text-[12px] text-neutral-500 max-sm:[&_th]:whitespace-nowrap`}>
          {groups && (
            <tr>
              {groups.map(([g, n], i) => (
                // 테두리 대신 inset 그림자: border-collapse 표의 고정 머리글은 크롬이 테두리를 안 칠해 그 1px 틈으로 스크롤된 행이 비침
                <th key={i} colSpan={n} style={{ boxShadow: [g && 'inset 0 -1px 0 var(--color-neutral-700)', i && edge].filter(Boolean).join(', ') || undefined }} className={`px-1.5 2xl:px-2 pt-2 pb-1 font-semibold text-neutral-300 max-sm:text-left ${tint(i) ? 'bg-neutral-800/60' : ''}`}>{g}</th>
              ))}
            </tr>
          )}
          <tr>
            {head.map((h, i) => {
              const k = sort?.keys[i]
              const on = k != null && cur.replace('-', '') === k
              const desc = on && cur.startsWith('-')
              const gp = grpOf(i)
              return (
                <th key={h} style={gp?.i && gp.from === i ? { boxShadow: edge } : undefined} className={`break-keep px-1.5 2xl:px-2 py-2 font-medium ${i < left ? 'text-left' : 'text-right'} ${gp && tint(gp.i) ? 'bg-neutral-800/60' : ''}`}>
                  <span className="inline-flex items-center gap-1">
                    {!sort ? <SortHead i={i}>{h}</SortHead> : k == null ? h : (
                      <Link href={sort!.href(on && desc ? k : `-${k}`)} className={on ? 'text-neutral-100' : 'hover:text-neutral-200'}>
                        {h}{on ? (desc ? '\u00a0↓' : '\u00a0↑') : ''}
                      </Link>
                    )}
                    {tips?.[i] && <Info text={tips[i]!} align={i < left ? 'left' : 'right'} />}
                  </span>
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody className="divide-y divide-neutral-800 text-neutral-200">{Children.toArray(children).length ? (sort ? children : <SortBody>{children}</SortBody>) : <tr><td colSpan={head.length} className={`${tdl} text-neutral-500`}>해당하는 항목이 없습니다</td></tr>}</tbody>
        {foot && <tfoot className="border-t border-neutral-700 font-medium text-neutral-100">{foot}</tfoot>}
      </table>
    </Box>
    </Wrap>
  )
}

export { sortRows } from './sort-rows'

/** 표 위 검색창: 같은 주소 쿼리를 유지한 채 f만 바꿈(폼 주소는 q가 만드는 경로) */
export function SearchBox({ q, f, n, total, placeholder, anchor }: { q: (o: { f?: string; sel?: string; d?: string }) => string; f?: string; n: number; total: number; placeholder: string; anchor?: string }) {
  const [path, query] = q({ f: undefined, sel: undefined, d: undefined }).split('?')
  const base = new URLSearchParams(query)
  return (
    <CleanForm action={`${path}${anchor ? `#${anchor}` : ''}`} className="flex w-full items-center gap-2 text-sm sm:w-auto">
      {[...base.entries()].filter(([k]) => k !== 'f').map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      <input name="f" defaultValue={f} autoComplete="off" placeholder={placeholder} className="min-w-0 flex-1 rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1 text-neutral-200 placeholder:text-neutral-600 sm:w-64 sm:flex-none" />
      <button className="shrink-0 rounded-md bg-neutral-800 px-3 py-1 text-neutral-200 hover:bg-neutral-700">찾기</button>
      {f && <Link href={q({ f: undefined, sel: undefined })} className="text-xs text-neutral-400 hover:text-neutral-200">지우기</Link>}
      <span className="shrink-0 text-xs text-neutral-500">{f ? `${n}건 / 전체 ${total}건` : `${total}건`}</span>
    </CleanForm>
  )
}

export const hit = (f: string | undefined, ...xs: (string | null | undefined)[]) => !f || typeof f !== 'string' || xs.some((x) => x?.toLowerCase().includes(f.trim().toLowerCase()))

/** 표 금액 칸: 만원, 억원으로 줄이고 원 단위는 마우스를 올리면 */
export function Money({ n }: { n: number | null | undefined }) {
  return <td className={td} title={won(n)} data-sort={n ?? undefined}>{n == null ? '-' : won2(n)}</td>
}

// tipAlign: 줄의 첫 카드는 말풍선이 왼쪽으로 펼쳐지면 사이드바 밑으로 잘려서 left로 줌
// href: 카드 전체를 누르면 그 목록으로(인혁 261125). 링크는 카드를 덮는 투명 층이고 ⓘ만 그 위에 올려 호버, 포커스가 그대로 됨
export function Tile({ label, value, full, delta, note, side, hint, tipAlign = 'right', href }: { label: string; value: string; full: string; delta?: React.ReactNode; note: string; side?: string; hint?: string; tipAlign?: 'left' | 'right'; href?: string }) {
  return (
    <div className="relative flex flex-col gap-3 rounded-xl border border-neutral-800 bg-neutral-900 p-4 has-[>a:hover]:bg-neutral-800/60">
      {href && <Link href={href} title={`${full}, 눌러서 목록 보기`} aria-label={`${label} 목록`} className="absolute inset-0 rounded-xl" />}
      <div className="flex h-6 items-start justify-between gap-2">
        <p className="whitespace-nowrap text-xs text-neutral-400">
          {label}
          {/* 펼친 ⓘ만 다른 카드 ⓘ(z-10) 위로: 좁은 화면 말풍선은 화면 아래 고정이라 뒤 카드와 겹침 */}
          {hint && <span className="relative z-10 ml-1 hover:z-40 focus-within:z-40"><Info text={hint} align={tipAlign} /></span>}
        </p>
        {href && <ArrowRight aria-hidden className="h-4 w-4 shrink-0 text-neutral-500" />}
      </div>
      {/* 줄바꿈 flex + gap: 「마진율」이 다음 줄로 넘어가도 금액과 같은 왼쪽 줄에서 시작(261117) */}
      <p className="flex flex-wrap items-baseline gap-x-2 text-2xl font-semibold text-neutral-50" title={full}>
        {value}
        {/* 「마진율 31.9%」가 갈라져 숫자만 다음 줄로 떨어지지 않게 한 덩어리로(261116) */}
        {side && <span className="whitespace-nowrap text-base font-medium text-neutral-300">{side}</span>}
      </p>
      <p className="mt-auto text-xs text-neutral-500">
        {delta}
        {delta ? ' ' : ''}
        {note}
      </p>
    </div>
  )
}

export function Panel({ id, title, sub, action, children }: { id?: string; title: React.ReactNode; sub: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    // 패널 안 표는 반경 4px(261116 감사: 같은 반경 12px 테두리가 겹쳐 이중 상자로 보임)
    <section id={id} className="space-y-4 rounded-xl border border-neutral-800 bg-neutral-900 p-5 [&_.tbl]:rounded-[4px]">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
        <div>
          <h2 className="text-sm font-semibold text-neutral-100">{title}</h2>
          <p className="mt-0.5 text-xs text-neutral-500">{sub}</p>
        </div>
        {action && <div className="shrink-0 whitespace-nowrap">{action}</div>}
      </div>
      {children}
    </section>
  )
}

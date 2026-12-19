'use client'
// 운영 리소스 한 표(인혁 261127, 261129 게이지와 리소스 예측 통합): 사람마다 지금 부담 막대와 주별 여유. 입력 줄(시작일, 필요 인원, 나눠 맡기)은 뺌(인혁 261129)
// 칸 값은 1인 기준(적정 캐파) − 그 주에도 진행 중일 크리에이터 수. 기본 순서는 지금 부담 큰 순, 머리글 버튼으로 지금 여유 큰 순. 줄을 누르면 구성과 안건(여러 줄 동시)
// 지난 주 칸(인혁 261129): 주간 잡이 쌓은 기록이 「지금」 왼쪽에 붙고, 처음엔 「지금」이 고정 열 바로 오른쪽에 오게 스크롤. 마우스로 끌어 좌우로 넘김
import { Fragment, useEffect, useRef, useState } from 'react'
import { ArrowDownUp, ChevronRight } from 'lucide-react'
import { loadTone } from './colors'
import { Info } from './ui'

// b: 반올림한 지금 부담(미배정, 인계 미지정은 null). free: 지난 주 + 지금 + 주별 여유, 주별 칸이 없는 줄(미배정, 옛 파일)은 null
// bar, body: 서버에서 그린 「지금 부담」 칸 안과 펼침(구성 줄, 안건 표). body 가 null 이면(옛 파일) 줄이 눌리지 않음. tags: 「손볼 것」 꼬리표
// wait: 운영팀 합류 전 꼬리표(「2월 합류」). 있으면 줄이 흐리고 joined(합류일) 전 칸은 그 꼬리표를 단 회색 빈칸
// left: 퇴사일(퇴사자 묶음). 그 뒤 칸은 「퇴사 후」 회색 빈칸. team: 나가기 전 운영팀이던 퇴사자(그 전 주 칸은 운영팀 합계에 넣음)
// wk: 주 칸마다 그 주 안건([유니크코드, 안건명, 석, 섭외 단계, 담당(운영팀 합계 줄)]). undefined 칸은 못 누름, null 은 「안건 기록 없음」.
// re: 지난 주는 그 주 기록에 목록이 없어 다시 계산한 목록, 지금·앞으로 주는 목록 합이 칸 원값과 다름
export type Wk = { l: [string, string, number, boolean?, string?][]; re: boolean }
export type HeatRow = { name: string; joined?: string | null; left?: string | null; team?: boolean; wait?: string; b: number | null; free: (number | null)[] | null; est: number[]; bar: React.ReactNode; tags: string[]; body: React.ReactNode; wk?: (Wk | null | undefined)[] }
// 요약 줄 버튼: 누르면 표 아래 「손볼 것」의 그 접힘(id)을 열고 스크롤
type Fix = { id: string; label: string }
type Tips = { owner: string; busy: string; now: string; move: string; week: string; late: string; fix: string }

// 칸 색은 게이지와 같은 함수(colors.ts loadTone). 여유 f = 기준 − 반올림한 부담이라 부담 = cap − f. 기준 초과(빨강)는 진하게(인혁 261216 「레드레드」)
const TONE = { red: 'bg-red-500/75 font-semibold text-red-50', yellow: 'bg-amber-400/35 text-amber-50', green: 'bg-emerald-500/15 text-neutral-100' }
const tone = (f: number, cap: number) => TONE[loadTone(cap - f, cap)]
// 펼친 줄 배경: neutral-800 절반을 neutral-900 위에 섞은 불투명 색(고정 칸 아래로 끌린 칸이 비치지 않게). 밝은 테마도 같은 변수라 따라감
// 점유 석(인혁 261219 「점유 석도 추가, 지금 유지하고」): 칸 위 작은 회색 줄 = 그 주 점유 석(기준 − 빈 석 = 반올림한 로드), 아래 색 칸 = 빈 석 그대로.
// 줄을 둘로 나누면 표 높이가 두 배라 한 칸에 위아래로 둠. 숫자가 없는 칸도 같은 높이의 빈 줄을 둬 줄 높이를 맞춤
const OCC = 'block pb-0.5 text-center text-[10px] leading-3 tabular-nums text-neutral-400'
const occ = (v: number | null) => <span className={OCC}>{v == null ? '\u00a0' : v}</span>
const TINT = 'bg-[color-mix(in_oklab,var(--color-neutral-800)_50%,var(--color-neutral-900))]'
const one = (x: number) => Math.round(x * 10) / 10
const TEAM = '운영팀 합계' // wkAt 키(사람 이름과 겹치지 않음)

export function AheadHeatmap({ cap, cols, ds, past = 0, late, ops, tb, rest, gone = [], tips, fixes }: { cap: number; cols: string[]; ds: string[]; past?: number; late: number; ops: HeatRow[]; tb: HeatRow[]; rest: HeatRow[]; gone?: HeatRow[]; tips: Tips; fixes: Fix[] }) {
  const [dragging, setDragging] = useState(false)
  const [open, setOpen] = useState<Set<string>>(() => new Set())
  const [wkAt, setWkAt] = useState<Map<string, number>>(() => new Map()) // 줄마다 펼친 주 칸(한 줄에 한 주, 운영팀 합계 줄은 TEAM)
  const [byFree, setByFree] = useState(false)
  const [wide, setWide] = useState(false) // 표가 상자보다 넓을 때만 「오늘로」(다 들어가면 끌어도 안 넘어감)
  const [lead, setLead] = useState(0) // 지난 주 칸 폭 합(지금 칸 위치 − 고정 열 폭)
  const [w, setW] = useState(36) // 지난 주 칸 한 칸 폭 = 맨 끝 주 칸 폭(261204, 미래 칸과 같게)
  const box = useRef<HTMLDivElement>(null)
  const tail = useRef<HTMLTableCellElement>(null) // 맨 끝 주 칸 머리글
  const edge = useRef<HTMLTableCellElement>(null) // 고정 칸 중 마지막(오른쪽 끝)
  const first = useRef<HTMLTableCellElement>(null) // 고정 칸 첫째(담당). 좁은 화면에선 둘째 칸이 고정이 아니라 이 칸 끝이 기준
  const now = useRef<HTMLTableCellElement>(null)
  const drag = useRef<{ x: number; l: number } | null>(null)
  const moved = useRef(false) // 끌기 뒤 따라오는 click 으로 줄이 펼쳐지지 않게
  // 「지금」 열을 고정 칸 바로 오른쪽에(지난 주는 왼쪽으로 숨김). 목표 = 지금 칸 위치 − 고정 열 폭.
  // 고정 칸은 sticky라 offsetLeft가 스크롤 양과 페이지 위치에 따라 바뀌므로 쓰지 않고, 화면상 오른쪽 끝 − 상자 왼쪽 끝으로 폭을 잼(스크롤과 무관)
  const gap = () => { const e = edge.current && getComputedStyle(edge.current).position === 'sticky' ? edge.current : first.current; return box.current && e && now.current ? now.current.offsetLeft - (e.getBoundingClientRect().right - box.current.getBoundingClientRect().left) : 0 }
  const toNow = () => {
    if (box.current) box.current.scrollLeft = gap()
  }
  // 표 최소 폭 = 상자 보이는 폭 + 지난 주 칸 폭(261129): 지난 주가 없을 때 배치에 지난 주 칸만 왼쪽에 붙어, 「지금」 뒤가 상자보다 좁아도 「오늘로」가 지금 칸을 고정 열에 붙임.
  // 지난 주 칸은 폭을 박아(w) 남는 폭이 그 칸으로 가지 않음. 미래 칸은 보이는 폭을 나눠 가지므로 그 폭을 재서 지난 주 칸에 줌(lead 를 바꿔도 미래 칸 폭은 그대로라 한 번에 맞음)
  useEffect(() => {
    const t = tail.current
    if (!t) return
    const ro = new ResizeObserver(() => setW(Math.round(t.getBoundingClientRect().width)))
    ro.observe(t)
    return () => ro.disconnect()
  }, [cols.length])
  useEffect(() => setLead(past ? Math.ceil(gap()) : 0), [past, w])
  useEffect(toNow, [past, lead])
  useEffect(() => {
    const b = box.current
    if (!b) return
    const ro = new ResizeObserver(() => setWide(b.scrollWidth > b.clientWidth))
    ro.observe(b)
    if (b.firstElementChild) ro.observe(b.firstElementChild) // 표 폭이 바뀌어도(글꼴 로드 등) 다시 판단
    return () => ro.disconnect()
  }, [])
  // 한 줄에 펼침 하나(인혁 261219 「미래 클릭하면 그냥 미래만 보이면돼 운영중 필요없고」): 주 칸을 열면 이름 펼침을 닫고, 이름 펼침을 열면 주 목록을 닫음
  const dropWk = (n: string) => setWkAt((m) => { const t = new Map(m); t.delete(n); return t })
  const toggle = (n: string) => {
    if (!open.has(n)) dropWk(n)
    setOpen((s) => {
      const t = new Set(s)
      if (!t.delete(n)) t.add(n)
      return t
    })
  }
  const toggleWk = (n: string, i: number) => {
    if (wkAt.get(n) !== i) setOpen((s) => { const t = new Set(s); t.delete(n); return t })
    setWkAt((m) => {
      const t = new Map(m)
      if (t.get(n) === i) t.delete(n)
      else t.set(n, i)
      return t
    })
  }
  // 요약 줄 버튼: 「손볼 것」 접힘을 열고 그 자리로
  const jump = (id: string) => {
    const d = document.getElementById(id)
    if (d instanceof HTMLDetailsElement) { d.open = true; d.scrollIntoView({ behavior: 'smooth', block: 'start' }) }
  }
  // cols[0..past-1] = 지난 주, cols[past] = 지금, 그 뒤 주마다
  const fr = (r: HeatRow, i: number) => r.free?.[i] ?? 0
  // 지금 여유 큰 순. 동률이면 지금 부담이 적은 사람 먼저: 줄은 지금 부담 큰 순으로 들어오므로(page.tsx) 뒤에 있던 줄이 앞. 주별 칸 없는 줄(미배정)은 끝 그대로
  const rank = (rs: HeatRow[]) => [...rs.filter((r) => r.free).map((r, i) => ({ r, i })).sort((a, b) => fr(b.r, past) - fr(a.r, past) || b.i - a.i).map((x) => x.r), ...rs.filter((r) => !r.free)]
  const order = (rs: HeatRow[]) => (byFree ? rank(rs) : rs)
  // 연도: 기준(지금 칸)과 해가 다른 날짜에만 「27년」을 붙임
  const yy = (i: number) => ds[i].slice(2, 4)
  const td = 'py-1 pl-3 text-right tabular-nums'
  // 고정 칸: 담당 w-32(「와타나베 히로코」까지 말줄임 없이), 지금 부담 w-59(인원 | 막대 120px | %, 261130 막대 크게)
  // 640px 미만은 둘째 칸 고정을 풂(두 칸 합 364px가 390 화면 상자보다 넓어 주별 칸이 안 보이던 것)
  const fix = ['sticky left-0 z-10 w-32 min-w-32 max-w-32', 'sticky left-32 z-10 w-59 min-w-59 max-w-59 max-sm:static']
  const span = fix.length + cols.length + 1
  // 묶음 머리글(261129: 작아서 구분이 약함). 끌어도 이름이 보이게 글자만 왼쪽에 붙임
  const sub = (t: string) => (
    <tr><td colSpan={span} className="border-t border-neutral-700 pb-1 pt-3 text-sm font-medium text-neutral-300"><span className="sticky left-0">{t}</span></td></tr>
  )
  // 60일 창 밖 칸(late부터)은 흐리게, 첫 칸에 점선 경계
  const cell = (i: number) => `px-0.5 py-0.5 ${i === past && past > 0 ? 'border-l border-neutral-600' : ''} ${i === late ? 'border-l border-dashed border-neutral-600' : ''} ${i < past ? 'opacity-50' : i >= late ? 'opacity-40' : ''}`
  // 월 눈금: 그 달 첫 칸(지금 칸 포함, 칸 날짜 기준)에 「N월」, 해가 바뀌면 「27년 1월」
  const months = ds.map((d, i) => (i && d.slice(0, 7) === ds[i - 1].slice(0, 7) ? '' : `${(i ? yy(i) !== yy(i - 1) : yy(i) !== yy(past)) ? `${yy(i)}년 ` : ''}${Number(d.slice(5, 7))}월`))
  // 펼침 안 ⓘ 말풍선 방향: 표 줄(합계, 묶음 머리 줄 '' 포함) 아래쪽 절반은 위로(tip-up), 위쪽은 아래로. 말풍선이 표 상자 위아래로 넘쳐 세로 스크롤이 생기지 않게
  // ponytail: 줄 순서로만 정함. 줄이 아주 적으면(대략 12줄 미만) 어느 쪽도 다 안 들어갈 수 있음, 그때는 펼칠 때 상자 안 위치를 재서 정함
  const flat = [...order(ops).map((r) => r.name), '', ...(tb.length ? ['', ...order(tb).map((r) => r.name)] : []), ...(rest.length ? ['', ...order(rest).map((r) => r.name)] : []), ...(gone.length ? ['', ...order(gone).map((r) => r.name)] : [])]
  // 주 칸 버튼(key = 줄 이름, 운영팀 합계는 TEAM)
  const wkBtn = (key: string, i: number, inner: React.ReactNode) => (
    <button type="button" aria-pressed={wkAt.get(key) === i} aria-label={`${key} ${i === past ? '지금' : `${cols[i]} 주`} 안건 보기`}
      onClick={(e) => { if (!(e.detail && moved.current)) toggleWk(key, i) }}
      className={`block w-full cursor-pointer rounded outline-none hover:ring-1 hover:ring-neutral-400 focus-visible:ring-1 focus-visible:ring-neutral-400 ${wkAt.get(key) === i ? 'ring-1 ring-neutral-200' : ''}`}>{inner}</button>
  )
  // 주 칸 펼침: 그 주 안건 표. v = 칸의 점유 석. 운영팀 합계 줄(key TEAM)은 담당 칸이 붙고, 칸 값이 사람마다 반올림한 합이라 목록 합과 소수만큼 다를 수 있음
  const wkPanel = (key: string, wi: number, w: Wk | null, v: number) => {
    const sum = one(w?.l.reduce((s, e) => s + e[2], 0) ?? 0)
    const tm = key === TEAM
    const tdc = 'px-1.5 py-2 2xl:px-2'
    return (
      <tr className={TINT}>
        <td colSpan={span} className="pb-3 pt-1">
          <div data-panel className="sticky left-0 z-[15] w-[100cqw] cursor-auto whitespace-normal pl-1.5 pr-3">
            <div className="space-y-2 border-l-2 border-neutral-600 pl-2">
              <p className="text-xs text-neutral-400">
                {`${tm ? '운영팀 ' : ''}${wi === past ? '지금' : `${cols[wi]} 주`}: `}
                {!w ? '이 주는 안건 기록이 없습니다' : `안건 ${w.l.length}건, ${sum}석`}
                {w?.re && (wi < past ? `. 그 주 계산 기록엔 안건 목록이 없어 운영보드 날짜로 다시 계산한 목록이라 칸의 점유 석(${v}석)과 다를 수 있습니다` : `. 목록 합이 칸의 점유 석(${v}석)과 달라 계산 규칙을 확인해야 합니다`)}
                {tm && w && !w.re && Math.round(sum) !== v && `. 칸의 점유 석(${v}석)은 사람마다 반올림한 값의 합이라 목록 합과 소수만큼 다릅니다`}
                <button type="button" onClick={() => toggleWk(key, wi)} className="ml-2 text-neutral-500 underline hover:text-neutral-300">닫기</button>
              </p>
              {w && w.l.length > 0 && (
                <table className="w-full text-[13px] 2xl:text-sm">
                  <thead className="text-[12px] text-neutral-500">
                    <tr>{['유니크코드', '안건', ...(tm ? ['담당'] : []), '석'].map((h, k, hs) => <th key={h} className={`whitespace-nowrap px-1.5 py-1.5 font-medium 2xl:px-2 ${k === hs.length - 1 ? 'text-right' : 'text-left'}`}>{h}</th>)}</tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-800 text-neutral-200">
                    {w.l.map(([c, n, x, st, who], k) => (
                      <tr key={k}>
                        <td className={`whitespace-nowrap ${tdc}`}>{c || <span className="text-neutral-500">코드 없음</span>}</td>
                        <td className={tdc}>{n}{st && <span className="ml-1.5 whitespace-nowrap rounded bg-neutral-800 px-1 text-[10px] text-neutral-400">섭외 단계</span>}</td>
                        {tm && <td className={`${tdc} text-neutral-400`}>{who}</td>}
                        <td className={`whitespace-nowrap text-right tabular-nums ${tdc}`}>{one(x)}석</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </td>
      </tr>
    )
  }
  // 한 줄: 담당(펼침 화살표) | 지금 부담 | 지난 주, 지금, 주별 여유 칸 | 손볼 것 꼬리표. 누르면(Enter, Space는 이름 버튼) 아래에 구성과 안건
  const line = (muted: boolean) => (r: HeatRow) => {
    const hot = r.b != null && r.b > cap ? 'font-semibold text-red-400' : '' // 기준 초과한 사람 이름도 빨강
    const can = r.body != null // 옛 파일(안건 목록 없음)은 펼침 없음: 커서, 화살표, 버튼(포커스) 모두 뺌
    const on = can && open.has(r.name)
    // 펼침은 고정 칸(이름, 지금 부담)만: 주별 칸, 손볼 것 칸은 끌기, 선택 자리라 눌러도 안 펼침(261129). 펼친 줄과 펼침 영역은 같은 배경
    const hit = can ? { onClick: (e: React.MouseEvent) => { if (!(e.detail && moved.current)) toggle(r.name) } } : {}
    const bg = `${on ? TINT : 'bg-neutral-900'} ${can ? 'cursor-pointer' : ''}`
    // 그 밖 담당 흐림은 칸 안 내용에만(261130): 줄(tr)에 걸면 끌 때 「지금」 실선, 60일 점선이 고정 칸 위로 비침(collapse 경계선이 줄 묶음 밖에서 그려짐)
    const dim = r.wait || r.left ? 'opacity-50' : muted ? 'opacity-80' : '' // left: 퇴사자 줄
    const wi = wkAt.get(r.name) // 펼친 주 칸
    const w = wi == null ? null : r.wk?.[wi] ?? null
    return (
      <Fragment key={r.name}>
        <tr className={on ? TINT : ''}>
          <td className={`${fix[0]} ${bg} py-1 pr-3 text-neutral-200`} {...hit}>
            {can ? (
              <button type="button" aria-expanded={on} className={`${dim} flex w-full min-w-0 items-center gap-1 rounded text-left outline-none focus-visible:ring-1 focus-visible:ring-neutral-500`}>
                <ChevronRight aria-hidden className={`size-3 shrink-0 text-neutral-500 transition-transform ${on ? 'rotate-90' : ''}`} />
                <span className={`truncate ${hot}`} title={r.name}>{r.name}</span>
              </button>
            ) : <span className={`${dim} flex min-w-0 items-center gap-1`}><span aria-hidden className="size-3 shrink-0" /><span className={`truncate ${hot}`} title={r.name}>{r.name}</span></span>}
          </td>
          <td className={`${fix[1]} ${bg} py-1 pl-3 pr-3`} {...hit}><span className={`${dim} flex items-center gap-2`}>{r.bar}</span></td>
          {r.free ? r.free.map((x, i) => {
            const inner = (
              <>
                <span className={dim ? `${dim} block` : 'block'}>{occ(x == null ? null : cap - x)}</span>
                {x == null && ((r.joined && ds[i] < r.joined) || (r.left && ds[i] > r.left)) ? <span title={r.left && ds[i] > r.left ? '퇴사 후' : r.wait ?? '입사 전'} className={`${dim} block rounded bg-neutral-800 py-1 text-xs`}>&nbsp;</span>
                  : x == null ? <span className={`${dim} block py-1 text-center text-xs text-neutral-600`}>·</span> : (
                  <span title={r.est[i] >= 0.5 ? `추정 종료로 풀린 ${Math.round(r.est[i])}석 포함` : undefined}
                    className={`${dim} block rounded py-1 text-center text-xs tabular-nums ${tone(x, cap)} ${r.est[i] >= 0.5 ? 'underline decoration-dotted underline-offset-2' : ''}`}>{x}</span>
                )}
              </>
            )
            // 주 칸(인혁 261219, 지난 주 → 지금·앞으로 주까지): 누르면 아래에 그 주 안건. 끌기 뒤 따라오는 click 은 무시(줄 펼침과 같은 가드)
            return (
              <td key={i} className={cell(i)}>
                {r.wk?.[i] !== undefined ? wkBtn(r.name, i, inner) : inner}
              </td>
            )
          }) : cols.length > 0 && <td colSpan={cols.length} />}
          {/* 꼬리표 줄바꿈은 상자 896px 이상에서만(261130): 1280 창에서 한 줄 꼬리표가 표를 20px 밀어 오른쪽 끝이 잘림. 좁은 상자는 어차피 넘쳐 줄만 높아지므로 한 줄 그대로 */}
          <td className={`${dim} py-1 pl-2`}><span className="inline-flex gap-x-1 pl-1 @4xl:flex-wrap">{r.tags.map((t) => <span key={t} className="whitespace-nowrap text-[11px] text-neutral-500">{t}</span>)}</span></td>
        </tr>
        {on && (
          <tr className={TINT}>
            <td colSpan={span} className="pb-3 pt-1">
              {/* 상자 보이는 폭(100cqw, 상자가 @container)에 고정, 왼쪽 선 + 이름 글자 시작 자리(화살표 12px + 간격 4px)부터 */}
              {/* z-[15]: 안건 표 ⓘ 말풍선이 아래 줄 고정 칸(z-10)에 가리지 않게, 머리글 말풍선(z-20)보다는 아래. 마우스, 포커스가 있는 펼침은 16(다른 펼침 위로) */}
              <div data-panel className={`sticky left-0 z-[15] w-[100cqw] cursor-auto hover:z-[16] focus-within:z-[16] whitespace-normal pl-1.5 pr-3 ${flat.indexOf(r.name) >= flat.length / 2 ? 'tip-up' : ''}`}>
                <div className="border-l-2 border-neutral-600 pl-2">{r.body}</div>
              </div>
            </td>
          </tr>
        )}
        {wi != null && wkPanel(r.name, wi, w, cap - r.free![wi]!)}
      </Fragment>
    )
  }
  // 운영팀 합계: 주마다 여유 합(0 미만은 0, 남의 여유를 깎지 않게)과 초과 합을 따로. 지난 주는 기록 있는 사람만, 아무도 없으면 「·」
  // 운영팀이던 퇴사자 줄도 넣음(인혁 261214): 퇴사일 뒤 칸은 null 이라 그 주에 운영팀이던 사람만 더해짐
  const team = [...ops, ...gone.filter((r) => r.team)]
  const sums = cols.map((_, i) => team.reduce((s, r) => (r.free?.[i] == null ? s : s + Math.max(0, r.free[i]!)), 0))
  const used = cols.map((_, i) => team.reduce((s, r) => (r.free?.[i] == null ? s : s + cap - r.free[i]!), 0)) // 점유 석 합(넘친 몫도 그대로)
  const has = cols.map((_, i) => team.some((r) => r.free?.[i] != null))
  const total = sums[past]
  const over = ops.reduce((s, r) => s + Math.max(0, -fr(r, past)), 0)
  // 운영팀 합계 줄 주 칸 안건(인혁 261219): 그 주 칸이 있는 운영팀 사람 목록을 유니크코드(없으면 안건명)로 합침. 한 사람이라도 목록이 없으면 못 누름
  const teamWk = cols.map((_, i): Wk | undefined => {
    const rs = team.filter((r) => r.free?.[i] != null)
    if (!rs.length || !rs.every((r) => r.wk?.[i])) return undefined
    const m = new Map<string, [string, string, number, boolean?, string?]>()
    for (const r of rs) {
      for (const [c, n, x, st] of r.wk![i]!.l) {
        const e = m.get(c || n)
        if (!e) m.set(c || n, [c, n, x, st, r.name])
        else { e[2] += x; e[3] ||= st; e[4] += `, ${r.name}` }
      }
    }
    return { l: [...m.values()].sort((a, b) => b[2] - a[2]), re: rs.some((r) => r.wk![i]!.re) }
  })
  const tw = wkAt.get(TEAM)
  const sumRow = (
    <tr className="border-t border-neutral-800 font-medium">
      <td className={`${fix[0]} bg-neutral-900 py-1 pr-3 text-neutral-300`}><span className="flex items-center gap-1"><span aria-hidden className="size-3 shrink-0" />운영팀 합계</span></td>
      <td className={`${fix[1]} bg-neutral-900 ${td} pr-3`}>{over > 0 && <span className="text-[11px] font-normal text-red-400">초과 {over}석</span>}</td>
      {sums.map((x, i) => {
        const inner = (
          <>
            {occ(has[i] ? used[i] : null)}
            {has[i] ? <span className="block rounded py-1 text-center text-xs tabular-nums text-neutral-100">{x}</span>
              : <span className="block py-1 text-center text-xs text-neutral-600">·</span>}
          </>
        )
        return <td key={i} className={cell(i)}>{teamWk[i] ? wkBtn(TEAM, i, inner) : inner}</td>
      })}
      <td />
    </tr>
  )
  // 요약: 운영팀 여유, 손볼 것 버튼. 초과·적정 이상 사람 이름은 표가 부담 순 정렬과 색으로 이미 보여 줘 뺌(261203)
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs">
        {cols.length > 0 && <span className="text-neutral-500">{`운영팀 점유 석 ${used[past]}석(명), 빈 석 ${total}석`}</span>}
        {cols.length > 0 && <span className="inline-flex items-center gap-1 text-neutral-500"><span className="text-[10px] text-neutral-400">작은 회색</span> 점유 석, <span className="rounded bg-emerald-500/15 px-1 text-neutral-100">색 칸</span> 빈 석</span>}
        {fixes.map((x) => <button key={x.id} type="button" onClick={() => jump(x.id)} className="text-neutral-400 underline hover:text-neutral-200">{x.label}</button>)}
        {cols.length > 0 && wide && (
          <span className="ml-auto inline-flex items-center gap-1">
            <button type="button" onClick={toNow} className="text-neutral-400 underline hover:text-neutral-200">
              {/* 오른쪽으로 끌면 scrollLeft 가 줄어 왼쪽(지난 주) 칸이 보임(onPointerMove: scrollLeft = l − dx) */}
              {past > 0 ? `오늘로 (오른쪽으로 끌면 지난 ${past}주)` : '오늘로'}
            </button>
            <Info text={tips.move} align="right" />
          </span>
        )}
      </div>
      {/* 끌기는 마우스 왼쪽 버튼만, 글자 선택은 실제로 끄는 동안에만 막음(평소엔 이름, 숫자 복사 가능). 가로 스크롤바 위에서 누르면 끌기 안 함(스크롤바 끌기와 겹침 방지). pb-3: 맥 오버레이 스크롤바가 마지막 줄을 덮지 않게.
          tabIndex: 사파리도 표를 눌러 고른 뒤 좌우 화살표로 넘김. 펼침 영역(data-panel)은 제자리에 고정이라 거기서 누르면 끌기 대신 글자 선택 */}
      <div ref={box} tabIndex={0} aria-label="운영 캐파 표, 좌우 화살표로 넘김"
        className={`@container cursor-grab overflow-x-auto rounded pb-3 outline-none focus-visible:ring-1 focus-visible:ring-neutral-500 active:cursor-grabbing ${dragging ? 'select-none' : ''}`}
        onPointerDown={(e) => {
          const b = box.current
          if (e.pointerType === 'mouse' && e.button === 0 && b && !(e.target as Element).closest('[data-panel]') && e.clientY < b.getBoundingClientRect().top + b.clientTop + b.clientHeight) { drag.current = { x: e.clientX, l: b.scrollLeft }; moved.current = false }
        }}
        onPointerMove={(e) => {
          if (!drag.current || !box.current) return
          const dx = e.clientX - drag.current.x
          if (!dragging && Math.abs(dx) > 3) { setDragging(true); moved.current = true; window.getSelection()?.removeAllRanges() }
          box.current.scrollLeft = drag.current.l - dx
        }}
        onPointerUp={() => { drag.current = null; setDragging(false) }} onPointerLeave={() => { drag.current = null; setDragging(false) }}
        onKeyDown={(e) => {
          if (box.current && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); box.current.scrollLeft += e.key === 'ArrowLeft' ? -48 : 48 }
        }}>
        <table className="w-full text-sm" style={past ? { minWidth: `calc(100cqw + ${lead}px)` } : undefined}>
          <thead>
            <tr className="whitespace-nowrap text-[11px] text-neutral-500">
              {/* z-30: 말풍선이 아래 고정 칸(z-10)과 둘째 머리글 줄 고정 칸(z-20)에 가리지 않게 */}
              {/* 주별 칸 ⓘ는 월 눈금 줄, 지금 부담 칸 오른쪽 끝(「지금」 ⓘ와 다른 줄이라 붙어 보이지 않게). 말풍선은 왼쪽으로(고정 열이 넓어 900px 창에서 오른쪽으로 펼치면 상자 밖으로 잘림) */}
              {fix.map((f, i) => <th key={i} className={`${f.replace('z-10', 'z-30')} bg-neutral-900 pr-3 text-right font-normal`}>{i === 1 && cols.length > 0 && <span className="inline-flex items-center gap-1">주별 칸<Info text={tips.week} align="right" /></span>}</th>)}
              {/* 한 달 = 한 칸(colSpan), 글자는 묶음 안에서 고정 열 오른쪽 끝(left-91 = w-32 + w-59, 640px 미만은 w-32)에 붙어 보이는 구간 왼쪽 끝에 옴. pr-2: 밀려 나가는 글자와 다음 달 글자 사이 8px */}
              {months.map((m, i) => m && <th key={i} colSpan={months.slice(i + 1).findIndex(Boolean) + 1 || months.length - i} className="text-left font-normal"><span className="sticky left-91 pr-2 max-sm:left-32">{m}</span></th>)}
              <th />
            </tr>
            <tr className="whitespace-nowrap text-xs text-neutral-500">
              <th ref={first} className={`${fix[0].replace('z-10', 'z-20')} bg-neutral-900 pb-1.5 pr-3 text-left font-normal`}><span className="inline-flex items-center gap-1">담당<Info text={tips.owner} /></span></th>
              {/* 정렬 전환: 부담 큰 순 ↔ 여유 큰 순(같은 값의 역순). title 없이 aria-label 과 글자로 지금 순서를 보여 줌 */}
              <th ref={edge} className={`${fix[1].replace('z-10', 'z-20')} bg-neutral-900 pb-1.5 pl-3 pr-3 text-left font-normal`}>
                <span className="flex items-center gap-1.5">
                  지금 로드
                  <button type="button" onClick={() => setByFree(!byFree)} aria-pressed={byFree} aria-label={`줄 순서 바꾸기, 지금 ${byFree ? '빈 석 많은 순' : '로드 큰 순'}`}
                    className="inline-flex items-center gap-0.5 rounded text-neutral-400 underline hover:text-neutral-200">
                    <ArrowDownUp aria-hidden className="size-3" />{byFree ? '빈 석순' : '로드순'}
                  </button>
                  <Info text={tips.busy} />
                </span>
              </th>
              {cols.map((c, i) => {
                const tip = i === past ? tips.now : i === late ? tips.late : null
                return (
                  <th key={i} ref={i === past ? now : i === cols.length - 1 ? tail : undefined} style={i < past ? { width: w } : undefined}
                    className={`min-w-9 pb-1.5 text-center font-normal ${i === past && past > 0 ? 'border-l border-neutral-600 pl-1.5' : ''} ${i === late ? 'border-l border-dashed border-neutral-600' : ''} ${i < past ? 'opacity-60' : ''}`}>
                    {/* 지금 칸, 60일 구간 칸 모두 말풍선을 왼쪽으로 펼침(오른쪽으로 펼치면 좁은 화면에서 상자 밖으로 잘리고, 보이지 않는 말풍선이 표보다 넓어져 가로 넘침) */}
                    {tip ? <span className="inline-flex items-center gap-0.5">{c}<Info text={tip} align="right" /></span> : c}
                  </th>
                )
              })}
              <th className="pb-1.5 pl-3 text-left font-normal"><span className="inline-flex items-center gap-1">손볼 것<Info text={tips.fix} align="right" /></span></th>
            </tr>
          </thead>
          <tbody>
            {order(ops).map(line(false))}
            {sumRow}
            {tw != null && wkPanel(TEAM, tw, teamWk[tw] ?? null, used[tw])}
            {tb.length > 0 && sub('트립브릿지 라인')}
            {order(tb).map(line(false))}
            {rest.length > 0 && sub('그 밖 담당')}
            {order(rest).map(line(true))}
            {gone.length > 0 && sub('퇴사자')}
            {order(gone).map(line(true))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

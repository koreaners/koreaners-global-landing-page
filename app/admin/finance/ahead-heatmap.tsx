'use client'
// 리소스 예측(인혁 261127): 시작일과 필요 인원을 넣으면 받을 수 있는 사람 순위, 주별 칸은 접어서.
// 칸 값은 상한 − 그 주에도 진행 중일 크리에이터 수. 새 안건은 칸에 안 들어가 여유는 시간이 갈수록 늘기만 하므로
// 기간 중 최저 여유는 늘 시작일 값(종료일 입력 불필요). 시작일이 칸 사이면 앞 칸(보수적)
// 지난 주 칸(인혁 261129): 주간 잡이 쌓은 기록이 「지금」 왼쪽에 붙고, 처음엔 「지금」이 왼쪽 끝에 오게 스크롤. 마우스로 끌어 좌우로 넘김
import { useEffect, useRef, useState } from 'react'
import { loadTone } from './colors'
import { Info } from './ui'

// stale, soon: [명, 건](명 먼저, 건수는 작은 회색 글씨), 없으면 null
export type HeatRow = { name: string; free: (number | null)[]; est: number[]; stale: [string, string] | null; soon: [string, string] | null }
type Tips = { free: string; now: string; late: string; stale: string; soon: string }

// 칸 색은 게이지와 같은 함수(colors.ts loadTone). 여유 f = 상한 − 반올림한 부담이라 부담 = cap − f
const TONE = { red: 'bg-red-500/45 text-red-50', yellow: 'bg-amber-400/35 text-amber-50', green: 'bg-emerald-500/15 text-neutral-100' }
const INK = { red: 'text-red-400', yellow: 'text-amber-300', green: 'text-neutral-100' }
const tone = (f: number, cap: number) => TONE[loadTone(cap - f, cap)]
const ink = (f: number, cap: number) => INK[loadTone(cap - f, cap)]

/** 필요 인원 need를 k명이 합이 맞게 나눈 몫(큰 몫부터). 10명을 3명이면 [4, 3, 3]. 사람이 인원보다 많으면 1명씩 need명만 */
export const shares = (need: number, k: number) => {
  const m = Math.min(k, need)
  return Array.from({ length: m }, (_, i) => Math.floor(need / m) + (i < need % m ? 1 : 0))
}

export function AheadHeatmap({ cap, cols, ds, past = 0, late, ops, tb, rest, tips }: { cap: number; cols: string[]; ds: string[]; past?: number; late: number; ops: HeatRow[]; tb: HeatRow[]; rest: HeatRow[]; tips: Tips }) {
  const [start, setStart] = useState('')
  const [need, setNeed] = useState('')
  const [split, setSplit] = useState('')
  const [dragging, setDragging] = useState(false)
  const box = useRef<HTMLDivElement>(null)
  const edge = useRef<HTMLTableCellElement>(null) // 고정 칸 중 마지막(오른쪽 끝)
  const now = useRef<HTMLTableCellElement>(null)
  const drag = useRef<{ x: number; l: number } | null>(null)
  // 「지금」 열을 고정 칸 바로 오른쪽에(지난 주는 왼쪽으로 숨김). 목표 = 지금 칸 위치 − 고정 열 폭.
  // 고정 칸은 sticky라 offsetLeft가 스크롤 양과 페이지 위치에 따라 바뀌므로 쓰지 않고, 화면상 오른쪽 끝 − 상자 왼쪽 끝으로 폭을 잼(스크롤과 무관)
  const toNow = () => {
    if (box.current && edge.current && now.current) box.current.scrollLeft = now.current.offsetLeft - (edge.current.getBoundingClientRect().right - box.current.getBoundingClientRect().left)
  }
  useEffect(toNow, [past])
  const dates = ds.slice(past + 1)
  // 여러 명이 나눠 맡으면 합이 맞게 나눔(주간 잡도 정담당 n분의 1로 셈). 줄 판정(✓, 받을 수 있는 날)은 가장 작은 몫, 가능 여부는 큰 몫부터 여유 큰 사람에게
  const k = Math.max(1, Math.floor(Number(split)) || 1)
  const parts = Number(need) > 0 ? shares(Math.ceil(Number(need)), k) : []
  const n = parts.length ? parts[parts.length - 1] : 0
  // cols[0..past-1] = 지난 주, cols[past] = 지금, cols[past+i] = dates[i-1]. 시작일 이전(또는 같은) 마지막 칸
  const at = past + (start ? dates.filter((d) => d <= start).length : 0)
  const fr = (r: HeatRow, i: number) => r.free[i] ?? 0
  const first = (r: HeatRow) => (n > 0 ? r.free.findIndex((f, i) => i >= at && (f ?? 0) >= n) : -1)
  // 동률이면 지금 부담이 적은 사람 먼저: 줄은 지금 부담 큰 순으로 들어오므로(page.tsx) 뒤에 있던 줄이 앞
  const rank = (rs: HeatRow[]) => rs.map((r, i) => ({ r, i })).sort((a, b) => fr(b.r, at) - fr(a.r, at) || b.i - a.i).map((x) => x.r)
  // 연도: 기준(지금 칸)과 해가 다른 날짜에만 「27년」을 붙임
  const yy = (i: number) => ds[i].slice(2, 4)
  const lab = (i: number) => `${yy(i) !== yy(past) ? `${yy(i)}년 ` : ''}${cols[i]}`
  const td = 'py-1 pl-3 text-right tabular-nums'
  // 고정 칸: 담당 w-28, 여유 w-16, 받을 수 있는 날 w-28
  const fix = ['sticky left-0 z-10 w-28 min-w-28 max-w-28', 'sticky left-28 z-10 w-16 min-w-16', 'sticky left-44 z-10 w-28 min-w-28']
  const nfix = n > 0 ? 3 : 2
  // 여유 열 이름은 연도 없이(고정 칸 폭 w-16을 넘으면 sticky 위치가 어긋남). 연도는 월 눈금이 보여 줌
  const head = ['담당', `${cols[at]} 여유`, ...(n > 0 ? [`${n}명 받을 수 있는 날`] : [])]
  const span = head.length + cols.length + 2
  // 묶음 머리글(261129: 작아서 구분이 약함). 끌어도 이름이 보이게 글자만 왼쪽에 붙임
  const sub = (t: string) => (
    <tr><td colSpan={span} className="border-t border-neutral-700 pb-1 pt-3 text-sm font-medium text-neutral-300"><span className="sticky left-0">{t}</span></td></tr>
  )
  // 60일 창 밖 칸(late부터)은 흐리게, 첫 칸에 점선 경계
  const cell = (i: number) => `px-0.5 py-0.5 ${i === past && past > 0 ? 'border-l border-neutral-600' : ''} ${i === late ? 'border-l border-dashed border-neutral-600' : ''} ${i < past ? 'opacity-50' : start && i < at ? 'opacity-40' : i >= late ? 'opacity-40' : ''}`
  // 월 눈금: 그 달 첫 칸(지금 칸 포함, 칸 날짜 기준)에 「N월」, 해가 바뀌면 「27년 1월」
  const months = ds.map((d, i) => (i && d.slice(0, 7) === ds[i - 1].slice(0, 7) ? '' : `${(i ? yy(i) !== yy(i - 1) : yy(i) !== yy(past)) ? `${yy(i)}년 ` : ''}${Number(d.slice(5, 7))}월`))
  // 입력 범위 밖은 조용히 처리하지 않고 알림
  const warn = [
    need !== '' && !(Number(need) > 0) && '필요 인원은 1명 이상만 셉니다',
    split !== '' && !(Number(split) >= 1) && '나눠 맡을 담당은 1명 이상만 셉니다',
    start && start < ds[past] && '시작일이 지나 지금 기준으로 봅니다',
    start && dates.length && start >= new Date(Date.parse(dates[dates.length - 1]) + 7 * 86_400_000).toISOString().slice(0, 10) && `${dates.length}주 밖이라 마지막 칸(${lab(cols.length - 1)}) 기준으로 봅니다`,
  ].filter(Boolean)
  // 한 표: 순위 줄 + 주별 칸(시작 주 열 강조, 그 앞 주는 흐리게)
  const line = (muted: boolean) => (r: HeatRow) => {
    const f = fr(r, at)
    const ok = n > 0 && f >= n
    const j = first(r)
    return (
      <tr key={r.name} className={n > 0 && !ok ? 'opacity-40' : muted ? 'opacity-80' : ''}>
        <td className={`${fix[0]} truncate bg-neutral-900 py-1 pr-3 text-neutral-200`}>{ok ? '✓ ' : ''}{r.name}</td>
        <td className={`${fix[1]} bg-neutral-900 ${td} font-medium ${ink(f, cap)}`}>{f}명</td>
        {n > 0 && <td className={`${fix[2]} bg-neutral-900 ${td} whitespace-nowrap text-neutral-300`}>{ok ? '바로' : j > 0 ? `${lab(j)}부터` : `${cols.length - 1 - past}주 안엔 없음`}</td>}
        {r.free.map((x, i) => (
          <td key={i} className={cell(i)}>
            {x == null ? <span className="block py-1 text-center text-xs text-neutral-600">·</span> : (
              <span title={r.est[i] >= 0.5 ? `추정 종료로 풀린 ${Math.round(r.est[i])}명 포함` : undefined}
                className={`block rounded py-1 text-center text-xs tabular-nums ${tone(x, cap)} ${start && i === at ? 'ring-1 ring-neutral-200' : ''} ${r.est[i] >= 0.5 ? 'underline decoration-dotted underline-offset-2' : ''}`}>{x}</span>
            )}
          </td>
        ))}
        {[r.stale, r.soon].map((x, i) => (
          <td key={i} className={`${td} whitespace-nowrap ${x ? 'text-neutral-300' : 'text-neutral-600'}`}>
            {x ? <>{x[0]} <span className="text-[11px] text-neutral-500">{x[1]}</span></> : '-'}
          </td>
        ))}
      </tr>
    )
  }
  const pool = [...ops, ...tb, ...rest]
  const okCount = n > 0 ? pool.filter((r) => fr(r, at) >= n).length : 0
  // 나눠 맡기 가능: 몫을 큰 것부터 여유 큰 사람에게 하나씩 맞춰 봄
  const top = pool.map((r) => fr(r, at)).sort((a, b) => b - a)
  const enough = parts.every((p, i) => i < top.length && top[i] >= p)
  // 운영팀 합계: 주마다 여유 합(0 미만은 0, 남의 여유를 깎지 않게)과 초과 합을 따로. 지난 주는 기록 있는 사람만, 아무도 없으면 「·」
  const sums = cols.map((_, i) => ops.reduce((s, r) => (r.free[i] == null ? s : s + Math.max(0, r.free[i]!)), 0))
  const has = cols.map((_, i) => ops.some((r) => r.free[i] != null))
  const total = sums[at]
  const over = ops.reduce((s, r) => s + Math.max(0, -fr(r, at)), 0)
  const sumRow = (
    <tr className="border-t border-neutral-800 font-medium">
      <td className={`${fix[0]} bg-neutral-900 py-1 pr-3 text-neutral-300`}>운영팀 합계</td>
      <td className={`${fix[1]} bg-neutral-900 ${td} text-neutral-100`}>{total}명{over > 0 && <span className="block text-[11px] font-normal text-red-400">초과 {over}명</span>}</td>
      {n > 0 && <td className={`${fix[2]} bg-neutral-900`} />}
      {sums.map((x, i) => (
        <td key={i} className={cell(i)}>
          {has[i] ? <span className={`block rounded py-1 text-center text-xs tabular-nums text-neutral-100 ${start && i === at ? 'ring-1 ring-neutral-200' : ''}`}>{x}</span>
            : <span className="block py-1 text-center text-xs text-neutral-600">·</span>}
        </td>
      ))}
      <td colSpan={2} />
    </tr>
  )
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-neutral-400">
        <label className="flex items-center gap-2">
          시작일
          <input type="date" value={start} onChange={(e) => setStart(e.target.value)}
            className="rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1 text-neutral-100 [color-scheme:dark]" />
        </label>
        <label className="flex items-center gap-2">
          필요 인원
          <input type="number" min={0} inputMode="numeric" value={need} onChange={(e) => setNeed(e.target.value)}
            className="w-20 rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1 text-right text-neutral-100 tabular-nums" />
          명
        </label>
        <label className="flex items-center gap-2">
          <input type="number" min={1} inputMode="numeric" value={split} placeholder="1" onChange={(e) => setSplit(e.target.value)}
            className="w-14 rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1 text-right text-neutral-100 tabular-nums" />
          명이서 나눠 맡기
        </label>
        <span className="text-xs text-neutral-500">
          {warn.length > 0 && <span className="text-amber-400">{warn.join(', ')} · </span>}
          {n > 0
            ? `${lab(at)} 기준${parts.length > 1 ? ` 1인당 ${new Set(parts).size > 1 ? parts.join(', ') : n}명,` : ''} ${okCount}명 가능${enough ? '' : `(${parts.length}명 필요, 부족)`}`
            : '시작일을 비우면 지금 기준'}
          {` · 운영팀 여유 ${total}명${over > 0 ? `, 초과 ${over}명` : ''}`}
        </span>
        {(start || need || split) && (
          <button type="button" onClick={() => { setStart(''); setNeed(''); setSplit('') }} className="text-xs text-neutral-400 underline hover:text-neutral-200">지우기</button>
        )}
        <button type="button" onClick={toNow} className="ml-auto text-xs text-neutral-400 underline hover:text-neutral-200">
          {past > 0 ? `오늘로 (왼쪽으로 끌면 지난 ${past}주)` : '오늘로'}
        </button>
      </div>
      {/* 끌기는 마우스 왼쪽 버튼만, 글자 선택은 실제로 끄는 동안에만 막음(평소엔 이름, 숫자 복사 가능). 가로 스크롤바 위에서 누르면 끌기 안 함(스크롤바 끌기와 겹침 방지).
          tabIndex: 사파리도 표를 눌러 고른 뒤 좌우 화살표로 넘김 */}
      <div ref={box} tabIndex={0} aria-label="리소스 예측 표, 좌우 화살표로 넘김"
        className={`cursor-grab overflow-x-auto rounded outline-none focus-visible:ring-1 focus-visible:ring-neutral-500 active:cursor-grabbing ${dragging ? 'select-none' : ''}`}
        onPointerDown={(e) => {
          const b = box.current
          if (e.pointerType === 'mouse' && e.button === 0 && b && e.clientY < b.getBoundingClientRect().top + b.clientTop + b.clientHeight) drag.current = { x: e.clientX, l: b.scrollLeft }
        }}
        onPointerMove={(e) => {
          if (!drag.current || !box.current) return
          const dx = e.clientX - drag.current.x
          if (!dragging && Math.abs(dx) > 3) { setDragging(true); window.getSelection()?.removeAllRanges() }
          box.current.scrollLeft = drag.current.l - dx
        }}
        onPointerUp={() => { drag.current = null; setDragging(false) }} onPointerLeave={() => { drag.current = null; setDragging(false) }}
        onKeyDown={(e) => {
          if (box.current && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) { e.preventDefault(); box.current.scrollLeft += e.key === 'ArrowLeft' ? -48 : 48 }
        }}>
        <table className="w-full text-sm">
          <thead>
            <tr className="whitespace-nowrap text-[11px] text-neutral-500">
              {/* 여유 열 ⓘ는 이 줄에(아래 줄에 두면 고정 칸 폭이 넘침). z-20: 말풍선이 아래 고정 칸(z-10)에 가리지 않게 */}
              {head.map((h, i) => <th key={h} className={`${fix[i].replace('z-10', 'z-20')} bg-neutral-900 ${i === 1 ? 'text-right font-normal' : ''}`}>{i === 1 && <Info text={tips.free} />}</th>)}
              {months.map((m, i) => <th key={i} className="text-left font-normal">{m}</th>)}
              <th colSpan={2} />
            </tr>
            <tr className="whitespace-nowrap text-xs text-neutral-500">
              {head.map((h, i) => (
                <th key={h} ref={i === nfix - 1 ? edge : undefined} className={`${fix[i]} bg-neutral-900 pb-1.5 font-normal ${i ? 'pl-3 text-right' : 'pr-3 text-left'}`}>{h}</th>
              ))}
              {cols.map((c, i) => (
                <th key={i} ref={i === past ? now : undefined}
                  className={`min-w-12 pb-1.5 text-center font-normal ${i === past && past > 0 ? 'border-l border-neutral-600' : ''} ${i === late ? 'border-l border-dashed border-neutral-600' : ''} ${start && i === at ? 'text-neutral-100' : ''} ${i < past ? 'opacity-60' : ''}`}>
                  {i === past || i === late ? <span className="inline-flex items-center gap-0.5">{c}<Info text={i === past ? tips.now : tips.late} /></span> : c}
                </th>
              ))}
              <th className="w-px pb-1.5 pl-3 text-right font-normal"><span className="inline-flex items-center gap-1">정리 필요<Info text={tips.stale} align="right" /></span></th>
              <th className="w-px pb-1.5 pl-3 text-right font-normal"><span className="inline-flex items-center gap-1">곧 시작<Info text={tips.soon} align="right" /></span></th>
            </tr>
          </thead>
          <tbody>
            {rank(ops).map(line(false))}
            {sumRow}
            {tb.length > 0 && sub('트립브릿지 라인')}
            {rank(tb).map(line(false))}
            {rest.length > 0 && sub('그 밖 담당')}
            {rank(rest).map(line(true))}
          </tbody>
        </table>
      </div>
    </div>
  )
}

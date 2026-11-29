'use client'
// 리소스 예측(인혁 261127): 사람마다 주별 여유, 지금 여유가 큰 순. 입력 줄(시작일, 필요 인원, 나눠 맡기)은 뺌(인혁 261129)
// 칸 값은 상한 − 그 주에도 진행 중일 크리에이터 수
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

export function AheadHeatmap({ cap, cols, ds, past = 0, late, ops, tb, rest, tips }: { cap: number; cols: string[]; ds: string[]; past?: number; late: number; ops: HeatRow[]; tb: HeatRow[]; rest: HeatRow[]; tips: Tips }) {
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
  // cols[0..past-1] = 지난 주, cols[past] = 지금, 그 뒤 주마다
  const fr = (r: HeatRow, i: number) => r.free[i] ?? 0
  // 지금 여유 큰 순. 동률이면 지금 부담이 적은 사람 먼저: 줄은 지금 부담 큰 순으로 들어오므로(page.tsx) 뒤에 있던 줄이 앞
  const rank = (rs: HeatRow[]) => rs.map((r, i) => ({ r, i })).sort((a, b) => fr(b.r, past) - fr(a.r, past) || b.i - a.i).map((x) => x.r)
  // 연도: 기준(지금 칸)과 해가 다른 날짜에만 「27년」을 붙임
  const yy = (i: number) => ds[i].slice(2, 4)
  const td = 'py-1 pl-3 text-right tabular-nums'
  // 고정 칸: 담당 w-28, 여유 w-16
  const fix = ['sticky left-0 z-10 w-28 min-w-28 max-w-28', 'sticky left-28 z-10 w-16 min-w-16']
  // 여유 열 이름은 연도 없이(고정 칸 폭 w-16을 넘으면 sticky 위치가 어긋남). 연도는 월 눈금이 보여 줌
  const head = ['담당', `${cols[past]} 여유`]
  const span = head.length + cols.length + 2
  // 묶음 머리글(261129: 작아서 구분이 약함). 끌어도 이름이 보이게 글자만 왼쪽에 붙임
  const sub = (t: string) => (
    <tr><td colSpan={span} className="border-t border-neutral-700 pb-1 pt-3 text-sm font-medium text-neutral-300"><span className="sticky left-0">{t}</span></td></tr>
  )
  // 60일 창 밖 칸(late부터)은 흐리게, 첫 칸에 점선 경계
  const cell = (i: number) => `px-0.5 py-0.5 ${i === past && past > 0 ? 'border-l border-neutral-600' : ''} ${i === late ? 'border-l border-dashed border-neutral-600' : ''} ${i < past ? 'opacity-50' : i >= late ? 'opacity-40' : ''}`
  // 월 눈금: 그 달 첫 칸(지금 칸 포함, 칸 날짜 기준)에 「N월」, 해가 바뀌면 「27년 1월」
  const months = ds.map((d, i) => (i && d.slice(0, 7) === ds[i - 1].slice(0, 7) ? '' : `${(i ? yy(i) !== yy(i - 1) : yy(i) !== yy(past)) ? `${yy(i)}년 ` : ''}${Number(d.slice(5, 7))}월`))
  // 한 표: 지금 여유 순 줄 + 주별 칸
  const line = (muted: boolean) => (r: HeatRow) => {
    const f = fr(r, past)
    return (
      <tr key={r.name} className={muted ? 'opacity-80' : ''}>
        <td className={`${fix[0]} truncate bg-neutral-900 py-1 pr-3 text-neutral-200`}>{r.name}</td>
        <td className={`${fix[1]} bg-neutral-900 ${td} font-medium ${ink(f, cap)}`}>{f}명</td>
        {r.free.map((x, i) => (
          <td key={i} className={cell(i)}>
            {x == null ? <span className="block py-1 text-center text-xs text-neutral-600">·</span> : (
              <span title={r.est[i] >= 0.5 ? `추정 종료로 풀린 ${Math.round(r.est[i])}명 포함` : undefined}
                className={`block rounded py-1 text-center text-xs tabular-nums ${tone(x, cap)} ${r.est[i] >= 0.5 ? 'underline decoration-dotted underline-offset-2' : ''}`}>{x}</span>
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
  // 운영팀 합계: 주마다 여유 합(0 미만은 0, 남의 여유를 깎지 않게)과 초과 합을 따로. 지난 주는 기록 있는 사람만, 아무도 없으면 「·」
  const sums = cols.map((_, i) => ops.reduce((s, r) => (r.free[i] == null ? s : s + Math.max(0, r.free[i]!)), 0))
  const has = cols.map((_, i) => ops.some((r) => r.free[i] != null))
  const total = sums[past]
  const over = ops.reduce((s, r) => s + Math.max(0, -fr(r, past)), 0)
  const sumRow = (
    <tr className="border-t border-neutral-800 font-medium">
      <td className={`${fix[0]} bg-neutral-900 py-1 pr-3 text-neutral-300`}>운영팀 합계</td>
      <td className={`${fix[1]} bg-neutral-900 ${td} text-neutral-100`}>{total}명{over > 0 && <span className="block text-[11px] font-normal text-red-400">초과 {over}명</span>}</td>
      {sums.map((x, i) => (
        <td key={i} className={cell(i)}>
          {has[i] ? <span className="block rounded py-1 text-center text-xs tabular-nums text-neutral-100">{x}</span>
            : <span className="block py-1 text-center text-xs text-neutral-600">·</span>}
        </td>
      ))}
      <td colSpan={2} />
    </tr>
  )
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-sm text-neutral-400">
        <span className="text-xs text-neutral-500">{`운영팀 여유 ${total}명${over > 0 ? `, 초과 ${over}명` : ''}`}</span>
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
                <th key={h} ref={i === fix.length - 1 ? edge : undefined} className={`${fix[i]} bg-neutral-900 pb-1.5 font-normal ${i ? 'pl-3 text-right' : 'pr-3 text-left'}`}>{h}</th>
              ))}
              {cols.map((c, i) => (
                <th key={i} ref={i === past ? now : undefined}
                  className={`min-w-12 pb-1.5 text-center font-normal ${i === past && past > 0 ? 'border-l border-neutral-600' : ''} ${i === late ? 'border-l border-dashed border-neutral-600' : ''} ${i < past ? 'opacity-60' : ''}`}>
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

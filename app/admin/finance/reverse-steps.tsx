'use client'
// 리소스 역산 과정 넘김(인혁 261203 「단계별로 쪼개져서 들어가는 느낌」): 운영 자리 → 계약 1건이 쓰는 자리 → 월 수주 → 구간 → 월 매출 → 지금과 부족분.
// 값은 page.tsx ReverseLive 가 계산해 넘김(같은 bandGaps, ROTATE), 여기선 단계 전환만
import { useState, type ReactNode } from 'react'

export type StepBand = {
  label: string; tone: string; hpd: number; rot: number; mix: number; slots: number; seats: number; deals: number
  perDeal: string; sales: string; salesPct: number; now: string; nowPct: number; gap: string; gapV: number
}

export function ReverseSteps({ team, cap, pool, avg, deals, total, nowTotal, short, bands }: {
  team: number; cap: number; pool: number; avg: number; deals: number; total: string; nowTotal: string; short: string; bands: StepBand[]
}) {
  const [k, setK] = useState(0)
  const top = bands.reduce((a, b, i) => (b.gapV > bands[a].gapV ? i : a), 0)
  const f1 = (x: number) => x.toFixed(1)
  const T: [string, ReactNode][] = [
    ['운영팀이 동시에 맡을 수 있는 자리', <>운영 {team}명 × 1인 상한 {cap}명 = <b>{pool}칸</b>. 점 하나가 크리에이터 1명을 맡는 자리이고, 이 자리가 운영팀이 낼 수 있는 매출의 한계입니다.</>],
    ['계약 1건은 자리를 몇 칸 쓰나', <>계약 1건은 <b>건당 크리에이터 × 운영 기간</b>만큼 자리를 씁니다(칸·월). {bands[0].label}은 {f1(bands[0].slots)}칸, {bands[3].label}은 <b>{f1(bands[3].slots)}칸</b>입니다. 건당 인원은 최근 9개월 실적, 기간은 운영보드 시작~종료일입니다.</>],
    ['그래서 한 달에 몇 건 받을 수 있나', <>수주 비중({bands.map((b) => `${Math.round(b.mix * 100)}%`).join(' · ')})대로 섞으면 계약 1건이 평균 <b>{f1(avg)}칸</b>을 씁니다. {pool}칸 ÷ {f1(avg)}칸 = <b>월 {Math.round(deals)}건</b>, 이게 월 수주 목표입니다. 덜 받으면 자리가 남고, 더 받으면 넘칩니다.</>],
    ['구간으로 쪼개기', <>{Math.round(deals)}건을 같은 비중으로 나누면 <b>{bands.map((b) => Math.round(b.deals)).join(' · ')}건</b>(주 약 {bands.map((b) => Math.round(b.deals / 4.3)).join(' · ')}건). 점 색은 그 건들이 차지하는 자리이고, {bands[3].label}은 {Math.round(bands[3].deals)}건인데 {Math.round(bands[3].seats)}칸을 씁니다.</>],
    ['건수 × 건당 공급가 = 월 매출 목표', <>구간마다 월 수주 × 건당 공급가(최근 실적)를 곱하면 <b>월 {total}</b>입니다. 같은 자리로 큰 돈을 내는 구간이 큰 몫을 가져갑니다.</>],
    ['지금과 비교하면', <>초록은 지금 진행 중 안건의 월 매출(공급가 ÷ 운영 기간)이고 합은 <b>{nowTotal}</b>, 모자라는 금액은 <b>{short}</b>입니다. 가장 큰 구멍은 <b>{bands[top].label} {bands[top].gap}</b>, 월 {Math.round(bands[top].deals)}건(주 약 {Math.round(bands[top].deals / 4.3)}건)이 목표입니다.</>],
  ]
  // 점 주인: 구간 자리 수를 반올림하고 끝 구간에서 합을 pool 에 맞춤
  const seats = bands.map((b) => Math.round(b.seats)); seats[seats.length - 1] += pool - seats.reduce((a, b) => a + b, 0)
  const owner = seats.flatMap((n, i) => Array(Math.max(0, n)).fill(i) as number[])
  const chips = bands.flatMap((b, i) => Array(Math.round(b.deals)).fill(i) as number[])
  const btn = 'rounded-md border border-neutral-700 px-3 py-1 text-xs text-neutral-200 hover:bg-neutral-800 disabled:opacity-30'
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <button type="button" className={btn} disabled={k === 0} onClick={() => setK(k - 1)}>←</button>
        <div className="flex flex-1 justify-center gap-1.5">
          {T.map((_, i) => (
            <button key={i} type="button" aria-label={`${i + 1}단계`} onClick={() => setK(i)} className={`size-6 rounded-full text-[11px] ${i === k ? 'bg-blue-300 font-semibold text-neutral-950' : 'border border-neutral-700 text-neutral-400 hover:bg-neutral-800'}`}>{i + 1}</button>
          ))}
        </div>
        <button type="button" className={btn} onClick={() => setK(k === T.length - 1 ? 0 : k + 1)}>{k === T.length - 1 ? '처음으로' : '다음 →'}</button>
      </div>
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="min-h-64">
          {(k === 0 || k === 3) && (
            <div className="grid grid-cols-[repeat(40,minmax(0,1fr))] gap-1">
              {owner.map((b, i) => <i key={i} className={`aspect-square rounded-full transition-colors duration-300 ${k === 3 ? bands[b].tone : 'bg-neutral-700'}`} style={{ transitionDelay: `${i * 3}ms` }} />)}
            </div>
          )}
          {k === 1 && (
            <div className="flex h-full items-end gap-4 pt-4">
              {bands.map((b) => (
                <div key={b.label} className="flex flex-1 flex-col items-center gap-1 text-center text-xs">
                  <i className={`rounded ${b.tone}`} style={{ width: `${Math.max(12, b.rot * 36)}px`, height: `${Math.max(8, (b.hpd / Math.max(...bands.map((x) => x.hpd))) * 100)}px` }} />
                  <span className="mt-1 text-neutral-300">{b.label}</span>
                  <span className="text-neutral-500">{f1(b.hpd)}명 × {b.rot}개월</span>
                  <b className="text-base tabular-nums text-neutral-50">{f1(b.slots)}칸</b>
                </div>
              ))}
            </div>
          )}
          {k === 2 && (
            <div className="space-y-2 text-xs">
              {bands.map((b) => (
                <div key={b.label} className="grid grid-cols-[7rem_1fr_9rem] items-center gap-2">
                  <span className="text-neutral-400">{b.label}</span>
                  <span className="h-3"><i className={`block h-3 rounded-r ${b.tone}`} style={{ width: `${(100 * b.mix * b.slots) / Math.max(...bands.map((x) => x.mix * x.slots))}%` }} /></span>
                  <span className="tabular-nums text-neutral-500">{Math.round(b.mix * 100)}% × {f1(b.slots)} = {(b.mix * b.slots).toFixed(2)}</span>
                </div>
              ))}
              <p className="border-t border-neutral-800 pt-2 text-sm text-neutral-300">계약 1건 평균 <b className="text-neutral-50">{f1(avg)}칸</b> · {pool}칸 ÷ {f1(avg)}칸 = <b className="text-neutral-50">월 {Math.round(deals)}건</b></p>
              <div className="flex flex-wrap gap-1 pt-1">{chips.map((b, i) => <i key={i} className={`size-3 rounded-sm ${bands[b].tone}`} />)}</div>
            </div>
          )}
          {k >= 4 && (
            <div className="space-y-3 text-xs">
              {bands.map((b, i) => (
                <div key={b.label} className="grid grid-cols-[7rem_1fr] gap-x-2 gap-y-1">
                  <span className="text-neutral-400">{b.label}</span>
                  <span className="relative h-4 rounded bg-neutral-800/60">
                    <i className={`absolute inset-y-0 left-0 rounded ${b.tone}`} style={{ width: `${b.salesPct}%` }} />
                    {k === 5 && <i className="absolute bottom-0 left-0 h-1.5 rounded bg-emerald-400" style={{ width: `${b.nowPct}%` }} />}
                  </span>
                  <span className="col-start-2 tabular-nums text-neutral-300">월 {Math.round(b.deals)}건 × {b.perDeal} = <b className="text-neutral-50">{b.sales}</b>
                    {k === 5 && <span className="text-neutral-500"> · 지금 {b.now} → <b className={i === top ? 'text-blue-300' : 'text-neutral-200'}>+{b.gap}</b></span>}
                  </span>
                </div>
              ))}
              <p className="text-sm text-neutral-300">월 매출 목표 <b className="text-neutral-50">{total}</b>{k === 5 && <> · 지금 {nowTotal} · 부족 <b className="text-neutral-50">{short}</b></>}</p>
            </div>
          )}
        </div>
        <div className="space-y-2">
          <p className="text-sm font-semibold text-neutral-50">{k + 1}. {T[k][0]}</p>
          <p className="text-sm leading-relaxed text-neutral-300">{T[k][1]}</p>
        </div>
      </div>
    </div>
  )
}

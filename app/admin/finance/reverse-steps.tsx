'use client'
// 리소스 역산 과정 넘김(인혁 261203 「단계별로 쪼개져서 들어가는 느낌」): 운영 자리 → 계약 1건이 쓰는 자리 → 월 수주 → 구간 → 월 매출 → 지금과 부족분.
// 값은 page.tsx ReverseLive 가 계산해 넘김(같은 bandGaps, ROTATE), 여기선 단계 전환만
import { useState, type ReactNode } from 'react'

export type StepBand = {
  label: string; tone: string; text: string; heads: number; hpd: number; rot: number; mix: number; slots: number; seats: number; deals: number
  perDeal: string; sales: string; salesPct: number; now: string; nowPct: number; nowRatio: number; gap: string; gapV: number
}
/** 한 벌 값: 1인 cap명 × 운영 인원 = pool 자리 기준. 적정(1인 상한의 75%)이 목표, 상한은 보조 줄(인혁 261203 「75%로 병기」) */
export type StepSet = { cap: number; pool: number; deals: number; total: string; short: string; bands: StepBand[] }

/** 한눈에 보기(인혁 261203 「이 화면이 관건」, 「1~6 흐름있게 타고 들어가는 느낌」): 단계 상자 6개를 위에서 아래로, 사이에 계산 연결선.
 *  ① 동시 자리 한 상자가 네 구간 줄기로 갈라지고, 줄기마다 ÷ 운영 기간, ÷ 건당 인원, × 건당 공급가를 타고 내려가 ⑥ 지금과 부족분에서 끝남. 막대는 같은 단계 안 비교 */
const STROKE = ['stroke-blue-700 light:stroke-blue-200', 'stroke-blue-500 light:stroke-blue-400', 'stroke-blue-300 light:stroke-blue-600', 'stroke-blue-100 light:stroke-blue-800']
export function ReverseLadder({ team, nowTotal, ok, hi }: { team: number; nowTotal: string; ok: StepSet; hi: StepSet }) {
  const bands = ok.bands
  const top = bands.reduce((a, b, i) => (b.gapV > bands[a].gapV ? i : a), 0)
  const nf = (x: number) => Math.round(x).toLocaleString('ko-KR')
  // 적정 자리, 크리에이터 수는 상한 값이 100 미만이면 소수 한 자리(상한 × 0.75라 정수로 안 떨어짐)
  const n1 = (x: number, ref: number) => (ref < 100 ? x.toFixed(1) : nf(x))
  const [okH, hiH] = [ok, hi].map((s) => s.bands.reduce((a, b) => a + b.heads, 0))
  const row = 'grid grid-cols-[11rem_repeat(4,minmax(0,1fr))_5.5rem] gap-x-3'
  // 왼쪽 세로 줄: 단계 번호 원을 세로선이 잇는다(연결 줄에서도 선이 끊기지 않게 같은 왼쪽 여백)
  const stage = (n: number, title: string, sub: string) => (
    <span className="relative flex items-center gap-2.5 py-1">
      <span className="absolute inset-y-0 left-[13px] w-0.5 bg-neutral-700" />
      <span className="relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full bg-blue-300 text-xs font-bold text-neutral-950 light:bg-blue-700 light:text-white">{n}</span>
      <span><b className="block text-sm font-semibold leading-tight text-neutral-50">{title}</b><span className="block text-[11px] leading-snug text-neutral-500">{sub}</span></span>
    </span>
  )
  const via = (txt: string) => (
    <span className="relative flex items-center pl-10 text-[11px] leading-snug text-neutral-500">
      <span className="absolute inset-y-0 left-[13px] w-0.5 bg-neutral-700" />{txt}
    </span>
  )
  // 합계 칸: 큰 글씨 적정, 아래 작은 줄 상한
  const tot = (t: string, sub: string, hl = false) => (
    <span className="self-center text-right tabular-nums">
      <span className={`block font-semibold ${hl ? 'text-lg text-blue-300 light:text-blue-700' : 'text-sm text-neutral-100'}`}>{t}</span>
      <span className="block text-[11px] text-neutral-400">상한 {sub}</span>
    </span>
  )
  // 단계 상자: 구간 색 막대(같은 단계 최대 대비), 짧으면 값을 막대 밖에. 큰 글씨 적정, 아래 작은 줄 상한
  const boxes = (vals: number[], txt: (i: number) => string, sub: (i: number) => string, side?: (i: number) => string) => {
    const m = Math.max(...vals) || 1
    return bands.map((b, i) => {
      const w = vals[i] / m
      return (
        <span key={b.label} className="relative h-12 self-center overflow-hidden rounded-lg bg-neutral-800/70 ring-1 ring-neutral-700/60">
          <i className={`absolute inset-y-0 left-0 ${b.tone}`} style={{ width: `${100 * w}%` }} />
          <span className={`absolute top-1 tabular-nums leading-tight ${w >= 0.3 ? `left-2.5 ${b.text}` : 'text-neutral-50'}`} style={w >= 0.3 ? undefined : { left: `calc(${100 * w}% + 0.5rem)` }}>
            <b className="block text-base font-semibold">{txt(i)}</b>
            <span className="block text-[11px] opacity-75">상한 {sub(i)}</span>
          </span>
          {side && <span className={`absolute right-2.5 top-2 text-[11px] tabular-nums ${w >= 0.85 ? b.text : 'text-neutral-400'}`}>{side(i)}</span>}
        </span>
      )
    })
  }
  // 연결 줄: 구간 줄기(구간 색 세로선) 위에 계산 알약, 아래 화살촉
  const pipes = (f: (b: StepBand) => string) => bands.map((b, i) => (
    <span key={b.label} className="relative flex h-10 items-center justify-center">
      <svg aria-hidden className="absolute inset-0 h-full w-full overflow-visible" preserveAspectRatio="none" viewBox="0 0 100 40">
        <path d="M50 0 V40" className={STROKE[i]} strokeWidth="2" vectorEffect="non-scaling-stroke" />
        <path d="M46 34 L50 40 L54 34" className={STROKE[i]} strokeWidth="2" fill="none" vectorEffect="non-scaling-stroke" />
      </svg>
      <span className="relative rounded-full border border-neutral-700 bg-neutral-900 px-2.5 py-0.5 text-xs font-medium tabular-nums text-neutral-100">{f(b)}</span>
    </span>
  ))
  return (
    <div className="space-y-3 overflow-x-auto rounded-xl border border-neutral-800 p-4">
      <p className="text-sm text-neutral-300">한눈에 보기 <span className="text-neutral-500">운영 자리 적정 {ok.pool}명(1인 {ok.cap}명), 상한 {hi.pool}명(1인 {hi.cap}명)이 구간별 월 매출이 되기까지, 위에서 아래로</span></p>
      <div className="min-w-[52rem]">
        <div className={`${row} pb-1`}><span />{bands.map((b) => <span key={b.label} className="text-center text-xs font-semibold text-neutral-300">{b.label}</span>)}<span className="text-right text-xs text-neutral-500">합계</span></div>

        <div className={row}>{stage(1, '동시 자리', `운영 ${team}명 × 1인 적정 ${ok.cap}명(상한 ${hi.cap}명)`)}
          <span className="col-span-4 flex h-10 items-center justify-center self-center rounded-lg bg-neutral-700/70 text-sm font-semibold text-neutral-50 ring-1 ring-neutral-600">동시에 맡을 수 있는 크리에이터 적정 {ok.pool}명(1인 {ok.cap}명), 상한 {hi.pool}명(1인 {hi.cap}명)</span>{tot(`${nf(ok.pool)}명`, `${nf(hi.pool)}명`)}</div>
        {/* 갈라짐: 한 상자에서 네 구간 줄기로 */}
        <div className={row}>{via(`안건 비중 ${bands.map((b) => Math.round(b.mix * 100)).join('·')}%로 나눔, 큰 구간은 인원이 많고 오래 걸려 자리를 더 씀`)}
          <span className="relative col-span-4 h-12">
            <svg aria-hidden className="absolute inset-0 h-full w-full" preserveAspectRatio="none" viewBox="0 0 400 48">
              {bands.map((_, i) => <path key={i} d={`M200 0 C200 26, ${50 + i * 100} 22, ${50 + i * 100} 48`} className={STROKE[i]} strokeWidth="2.5" fill="none" vectorEffect="non-scaling-stroke" />)}
            </svg>
          </span><span /></div>
        <div className={row}>{stage(2, '구간별 자리', '구간 안건이 동시에 차지하는 자리')}{boxes(bands.map((b) => b.seats), (i) => `${n1(bands[i].seats, hi.bands[i].seats)}명`, (i) => `${nf(hi.bands[i].seats)}명`, (i) => `안건 ${Math.round(bands[i].mix * 100)}%`)}{tot(`${nf(ok.pool)}명`, `${nf(hi.pool)}명`)}</div>
        <div className={row}>{via('÷ 운영 기간(안건 하나가 자리를 잡는 기간)')}{pipes((b) => `÷ ${b.rot}개월`)}<span /></div>
        <div className={row}>{stage(3, '월 리소스', '한 달에 새로 비는 자리')}{boxes(bands.map((b) => b.heads), (i) => `${n1(bands[i].heads, hi.bands[i].heads)}명`, (i) => `${nf(hi.bands[i].heads)}명`)}{tot(`${n1(okH, hiH)}명`, `${nf(hiH)}명`)}</div>
        <div className={row}>{via('÷ 건당 크리에이터(최근 9개월 실적)')}{pipes((b) => `÷ ${b.hpd.toFixed(1)}명`)}<span /></div>
        <div className={row}>{stage(4, '월 수주 목표', '매달 새로 따야 하는 계약')}{boxes(bands.map((b) => b.deals), (i) => `${nf(bands[i].deals)}건`, (i) => `${nf(hi.bands[i].deals)}건`, (i) => `주 ${nf(bands[i].deals / 4.3)}건`)}{tot(`${nf(ok.deals)}건`, `${nf(hi.deals)}건`)}</div>
        <div className={row}>{via('× 건당 공급가(최근 9개월 실적)')}{pipes((b) => `× ${b.perDeal}`)}<span /></div>
        <div className={row}>{stage(5, '월 매출 목표', `운영팀이 적정(상한의 ${Math.round((100 * ok.cap) / hi.cap)}%)만큼 찼을 때`)}{boxes(bands.map((b) => b.salesPct), (i) => bands[i].sales, (i) => hi.bands[i].sales)}{tot(ok.total, hi.total, true)}</div>
        <div className={row}>{via('지금 진행 중 안건과 비교(공급가 ÷ 운영 기간)')}{pipes(() => '지금은?')}<span /></div>
        {/* ⑥ 목표 = 상자 전체, 초록 = 지금 채운 몫, 오른쪽 = 모자라는 금액 */}
        <div className={row}>{stage(6, '지금과 부족분', '초록 = 지금 채운 몫')}
          {bands.map((b, i) => (
            <span key={b.label} className={`relative h-16 self-center overflow-hidden rounded-lg bg-neutral-800/70 ring-1 ${i === top ? 'ring-2 ring-blue-300 light:ring-blue-700' : 'ring-neutral-700/60'}`}>
              <i className="absolute inset-y-0 left-0 bg-emerald-500/70" style={{ width: `${Math.min(100, b.nowRatio * 100)}%` }} />
              <span className="absolute left-2.5 top-1 text-[11px] tabular-nums text-neutral-200">지금 {b.now} ({Math.round(b.nowRatio * 100)}%)</span>
              <b className="absolute left-2.5 top-[1.15rem] text-base font-semibold tabular-nums text-neutral-50">{b.gapV > 0 ? `+${b.gap}` : '채움'}</b>
              <span className="absolute bottom-1 left-2.5 text-[11px] tabular-nums text-neutral-300">상한 {hi.bands[i].gapV > 0 ? `+${hi.bands[i].gap}` : '채움'}</span>
              {i === top && b.gapV > 0 && <span className="absolute bottom-1.5 right-2 rounded-full bg-blue-300 px-1.5 text-[10px] font-semibold text-neutral-950 light:bg-blue-700 light:text-white">1순위</span>}
            </span>
          ))}
          <span className="self-center text-right tabular-nums"><span className="block text-[11px] text-neutral-400">지금 {nowTotal}</span><b className="block text-lg font-semibold text-blue-300 light:text-blue-700">+{ok.short}</b><span className="block text-[11px] text-neutral-400">상한 +{hi.short}</span></span></div>
      </div>
      <p className="text-xs text-neutral-500">큰 숫자는 적정(1인 {ok.cap}명) 목표, 작은 「상한」 줄은 1인 {hi.cap}명일 때 값입니다. 막대는 같은 단계 안 비교, ⑥ 상자 하나가 그 구간 적정 월 매출 목표이고 초록이 지금 채운 몫입니다.</p>
    </div>
  )
}


export function ReverseSteps({ team, avg, nowTotal, ok, hi }: { team: number; avg: number; nowTotal: string; ok: StepSet; hi: StepSet }) {
  // 목표는 적정 한 벌, 상한은 괄호 보조(인혁 261203 「75%로 병기」)
  const { cap, pool, deals, total, short, bands } = ok
  const [k, setK] = useState(0)
  const top = bands.reduce((a, b, i) => (b.gapV > bands[a].gapV ? i : a), 0)
  const f1 = (x: number) => x.toFixed(1)
  const T: [string, ReactNode][] = [
    ['운영팀이 동시에 맡을 수 있는 자리', <>운영 {team}명 × 1인 적정 {cap}명 = <b>{pool}칸</b>(상한 1인 {hi.cap}명이면 {hi.pool}칸). 점 하나가 크리에이터 1명을 맡는 자리이고 한 줄이 운영 1명입니다. 목표는 적정 자리로 잡고, 상한이 운영팀이 낼 수 있는 매출의 한계입니다.</>],
    ['계약 1건은 자리를 몇 칸 쓰나', <>계약 1건은 <b>건당 크리에이터 × 운영 기간</b>만큼 자리를 씁니다(칸·월). {bands[0].label}은 {f1(bands[0].slots)}칸, {bands[3].label}은 <b>{f1(bands[3].slots)}칸</b>입니다. 건당 인원은 최근 9개월 실적, 기간은 운영보드 시작~종료일입니다.</>],
    ['그래서 한 달에 몇 건 받을 수 있나', <>수주 비중({bands.map((b) => `${Math.round(b.mix * 100)}%`).join(' · ')})대로 섞으면 계약 1건이 평균 <b>{f1(avg)}칸</b>을 씁니다. {pool}칸 ÷ {f1(avg)}칸 = <b>월 {Math.round(deals)}건</b>, 이게 월 수주 목표입니다(상한 {hi.pool}칸이면 월 {Math.round(hi.deals)}건). 덜 받으면 자리가 남고, 더 받으면 넘칩니다.</>],
    ['구간으로 쪼개기', <>{Math.round(deals)}건을 같은 비중으로 나누면 <b>{bands.map((b) => Math.round(b.deals)).join(' · ')}건</b>(주 약 {bands.map((b) => Math.round(b.deals / 4.3)).join(' · ')}건, 상한이면 {hi.bands.map((b) => Math.round(b.deals)).join(', ')}건). 점 색은 그 건들이 차지하는 자리이고, {bands[3].label}은 {Math.round(bands[3].deals)}건인데 {Math.round(bands[3].seats)}칸을 씁니다.</>],
    ['건수 × 건당 공급가 = 월 매출 목표', <>구간마다 월 수주 × 건당 공급가(최근 실적)를 곱하면 <b>월 {total}</b>입니다(상한 {hi.total}). 같은 자리로 큰 돈을 내는 구간이 큰 몫을 가져갑니다.</>],
    ['지금과 비교하면', <>초록은 지금 진행 중 안건의 월 매출(공급가 ÷ 운영 기간)이고 합은 <b>{nowTotal}</b>, 모자라는 금액은 <b>{short}</b>입니다(상한 기준 {hi.short}). 가장 큰 구멍은 <b>{bands[top].label} {bands[top].gap}</b>, 월 {Math.round(bands[top].deals)}건(주 약 {Math.round(bands[top].deals / 4.3)}건)이 목표입니다.</>],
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
            <div className="grid gap-1" style={{ gridTemplateColumns: `repeat(${cap}, minmax(0, 1fr))` }}>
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
              <p className="border-t border-neutral-800 pt-2 text-sm text-neutral-300">계약 1건 평균 <b className="text-neutral-50">{f1(avg)}칸</b> · {pool}칸 ÷ {f1(avg)}칸 = <b className="text-neutral-50">월 {Math.round(deals)}건</b> <span className="text-neutral-500">(상한 {hi.pool}칸이면 월 {Math.round(hi.deals)}건)</span></p>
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
                  <span className="col-start-2 tabular-nums text-neutral-300">월 {Math.round(b.deals)}건 × {b.perDeal} = <b className="text-neutral-50">{b.sales}</b> <span className="text-neutral-500">(상한 {hi.bands[i].sales})</span>
                    {k === 5 && <span className="text-neutral-500"> · 지금 {b.now} → <b className={i === top ? 'text-blue-300' : 'text-neutral-200'}>+{b.gap}</b></span>}
                  </span>
                </div>
              ))}
              <p className="text-sm text-neutral-300">월 매출 목표 <b className="text-neutral-50">{total}</b> <span className="text-neutral-500">(상한 {hi.total})</span>{k === 5 && <> · 지금 {nowTotal} · 부족 <b className="text-neutral-50">{short}</b> <span className="text-neutral-500">(상한 {hi.short})</span></>}</p>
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

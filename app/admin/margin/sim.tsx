'use client'
// 마진 시뮬레이터 화면(page.tsx 가 어드민에게만 입력 원값을 넘김). 칸을 바꾸면 bandSim 으로 바로 다시 계산하고 지금 라이브 값(기본 입력)과의 차이를 같이 보여 줌
import { useState } from 'react'
import { bandSim, MARGIN_BANDS, simDefaults, type BandInputs, type SimKnobs } from '@/lib/finance/model'
import { BAND_TEXT, BAND_TONE } from '../finance/reverse-sets'
import { eok2, Info, Notes, Panel, Table, td, tdl, Tile } from '../finance/ui'

export type Live = { be: number[]; floor: number[]; goal: number[]; beAll: number; small: number[] }

// 칸: [키, 이름, 설명]. 비중 네 칸은 따로. 석 비용은 입력이 아니라 계산 값(인혁 261217)
type Knob = Exclude<keyof SimKnobs, 'mix'>
const FIELDS: [Knob | 'seat', string, string][] = [
  ['n', '운영 인원(명)', '운영 인원: 사다리의 시작이자 운영 인건비(인원 × 1인 인건비)의 인원입니다.'],
  ['seatOk', '1인 적정 석', '1인 적정 석: 운영 1명이 동시에 맡는 크리에이터 수입니다. 늘리면 같은 인원으로 건수와 매출이 늘고, 운영 인건비 총액은 그대로이며 석 비용은 줄어듭니다.'],
  ['salesX', '매출 배수(배)', '매출 배수: 사다리 건수는 그대로 두고 건당 공급가를 이 배수만큼 바꿉니다. 운영 인원을 늘린 매출은 사다리가 따로 계산합니다.'],
  ['seat', '석 비용(원/석·월, 자동)', '석 비용: 1인 운영 인건비(11월 임금대장, 4대보험·퇴직금 포함) ÷ 1인 적정 석입니다. 직접 바꾸는 칸이 아니고, 1인 적정 석을 바꾸면 따라 바뀝니다.'],
  ['salesFixX', '영업 인건비 배수', '영업 인건비 배수: 건수 × 공수 가중으로 나누는 영업 인건비 총액에 곱합니다.'],
  ['mgmtFixX', '경영지원팀 인건비 배수', '경영지원팀 인건비 배수: 건수로 나누는 경영지원팀 인건비 총액에 곱합니다.'],
  ['otherFixX', '공통 고정비 배수', '공통 고정비 배수: 인건비 밖 나머지 고정비(매출 비례 배분)에 곱합니다.'],
]
const KNOBS = FIELDS.flatMap(([k]) => (k === 'seat' ? [] : [k]))
// 칸은 정산 마스터 필터 칸(sel)과 같은 모양, 라벨과 칸 간격은 견적 계산기와 같은 gap-3(인혁 261217). space-y 는 라벨 글자(텍스트 노드)에 안 먹음
const field = 'flex flex-col gap-3 text-xs text-neutral-400'
const input = 'w-full rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1 text-sm tabular-nums text-neutral-200 focus:border-neutral-500 focus:outline-none'
const num = (v: string) => { const t = v.trim().replace(/,/g, ''); return /^\d+(\.\d+)?$/.test(t) ? Number(t) : NaN }
const show = (x: number) => (Number.isInteger(x) ? x.toLocaleString('ko-KR') : String(Math.round(x * 1000) / 1000))
const pct = (x: number | null | undefined) => (x == null ? '-' : `${x}%`)
// 손익분기 몫(올림 전 비율) → 소수 한 자리 %
const part = (x: number | null) => (x == null ? '-' : `${(x * 100).toFixed(1)}%`)
// 라이브 대비 차이(%p). 같으면 빈 글자
const diff = (x: number | null | undefined, y: number | null | undefined, digits = 0) => {
  if (x == null || y == null) return ''
  const v = Math.round((x - y) * 10 ** digits) / 10 ** digits
  return v ? `${v > 0 ? '+' : '−'}${Math.abs(v).toFixed(digits)}%p` : ''
}

export function MarginSim({ I, n, live, now, off }: { I: BandInputs; n: number; live: Live; now: number | null; off: string[] }) {
  const D = simDefaults(I, n)
  const start = Object.fromEntries([...KNOBS.map((k) => [k, show(D[k])]), ...D.mix.map((m, i) => [`mix${i}`, show(Math.round(m * 1000) / 10)])]) as Record<string, string>
  const [f, setF] = useState(start)
  // 칸 글자가 기본값 글자 그대로면 반올림 전 기본값(비중)을 써서 기본 화면이 라이브와 똑같이 나오게
  const val = (k: string, d: number) => (f[k] === start[k] ? d : num(f[k]))
  const raw = { ...Object.fromEntries(KNOBS.map((k) => [k, val(k, D[k])])), mix: D.mix.map((m, i) => val(`mix${i}`, m * 100)) } as Omit<SimKnobs, 'mix'> & { mix: number[] }
  const mixSum = raw.mix.reduce((a, b) => a + b, 0)
  const bad = [...FIELDS.filter(([k]) => k !== 'seat' && !(raw[k] > 0)).map(([, l]) => l), ...(raw.mix.some((m) => Number.isNaN(m)) || !(mixSum > 0) ? ['구간 안건 비중'] : [])]
  const knobs: SimKnobs = bad.length ? D : { ...raw, mix: raw.mix.map((m) => m / mixSum) }
  const r = bandSim(I, knobs), b = bandSim(I, D)
  const changed = JSON.stringify(f) !== JSON.stringify(start)
  // 막대 눈금: 손익분기, 목표 가운데 큰 값보다 조금 넓게(최소 60%)
  const top = Math.max(60, ...[...r.be, ...r.goal, ...r.small.map((s) => s.be)].map((x) => (x ?? 0) + 8))
  const at = (v: number) => `${(100 * Math.max(0, Math.min(v, top))) / top}%`
  const bars: { label: string; i: number; be: number | null; floor: number | null; goal: number | null; note: string; sub?: boolean }[] = [
    { label: MARGIN_BANDS[0].label, i: 0, be: r.be[0], floor: r.floor[0], goal: r.goal[0], note: `최소 ${pct(r.floor[0])} · 손익분기 ${pct(r.be[0])}` },
    ...r.small.map((s) => ({ label: `· ${s.label}`, i: 0, be: s.be, floor: r.floor[0], goal: r.goal[0], note: `건수 ${Math.round(s.share * 100)}%`, sub: true })),
    ...[1, 2, 3].map((i) => ({ label: MARGIN_BANDS[i].label, i, be: r.be[i], floor: r.floor[i], goal: r.goal[i], note: `하한 ${pct(r.floor[i])} · 손익분기 ${pct(r.be[i])}` })),
  ]
  // 라이브 대비 차이. good: 낮을수록 좋은 값(low), 높을수록 좋은 값(high), 좋고 나쁨이 없는 값(none, 회색)
  const delta = (x: number, y: number, good: 'low' | 'high' | 'none') => {
    const t = diff(x, y, 1)
    return t && <span className={`text-sm font-normal ${good === 'none' ? 'text-neutral-400' : (x < y) === (good === 'low') ? 'text-emerald-400' : 'text-red-400'}`}>{t}</span>
  }
  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold text-neutral-50">마진 시뮬레이터</h1>
          <div className="text-xs text-neutral-500">운영 인원, 매출, 고정비를 바꾸면 구간 손익분기, 하한, 목표를 다시 계산합니다. 기본값은 지금 라이브 구간 선(주간 리포트, 운영 {n}명)이고 어드민에게만 보입니다</div>
        </div>
        <button type="button" disabled={!changed} onClick={() => setF(start)} className="shrink-0 rounded-md border border-neutral-700 px-3 py-1.5 text-xs text-neutral-200 hover:bg-neutral-800 disabled:opacity-40">기본값으로</button>
      </div>

      {off.length > 0 && (
        <p className="rounded-md border border-red-900 bg-red-950/40 px-3 py-2 text-sm text-red-200">기본 입력으로 다시 계산한 {off.join(', ')}이(가) 주간 리포트 값과 다릅니다. 시뮬레이터 식이 brain 구간 선 식과 어긋났습니다.</p>
      )}

      <Panel title="입력" sub="칸을 바꾸면 바로 다시 계산합니다. 금액은 부가세 제외">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {FIELDS.map(([k, label, tip]) => k === 'seat' ? (
            <div key={k} className={field}>
              <span className="inline-flex items-center gap-1">{label}<Info text={tip} /></span>
              <output className="rounded-md border border-dashed border-neutral-700 px-2 py-1 text-sm tabular-nums text-neutral-300">{show(Math.round(r.seat))}</output>
            </div>
          ) : (
            <label key={k} className={field}>
              <span className="inline-flex items-center gap-1">{label}<Info text={tip} /></span>
              <input name={k} value={f[k]} onChange={(e) => setF({ ...f, [k]: e.target.value })} inputMode="decimal" className={`${input} ${f[k] !== start[k] ? 'border-blue-500' : ''}`} />
            </label>
          ))}
        </div>
        <div className="space-y-3">
          <p className="inline-flex items-center gap-1 text-xs text-neutral-400">구간 안건 비중(%)<Info text="구간 안건 비중: 월 안건을 네 구간에 나누는 비중입니다. 합이 100이 아니면 100으로 맞춰 계산합니다." /></p>
          <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
            {MARGIN_BANDS.map((m, i) => (
              <label key={m.lo} className="flex flex-col gap-3 text-xs text-neutral-500">{m.label}
                <input name={`mix${i}`} value={f[`mix${i}`]} onChange={(e) => setF({ ...f, [`mix${i}`]: e.target.value })} inputMode="decimal" className={`${input} ${f[`mix${i}`] !== start[`mix${i}`] ? 'border-blue-500' : ''}`} />
              </label>
            ))}
          </div>
          {!bad.length && Math.abs(mixSum - 100) > 0.05 && <p className="text-xs text-amber-300">비중 합이 {Math.round(mixSum * 10) / 10}%라 100%로 맞춰 계산합니다.</p>}
        </div>
        {bad.length > 0 && <p className="rounded-md border border-red-900 bg-red-950/40 px-3 py-2 text-sm text-red-200">{bad.join(', ')}: 0보다 큰 숫자만 넣으십시오. 고칠 때까지 기본값으로 계산합니다.</p>}
        <p className="text-xs text-neutral-400">
          목표 매출 <span className="tabular-nums text-neutral-100">{eok2(r.sales)}</span>(월 {Math.round(r.deals * 10) / 10}건, 운영 {knobs.n}명 × {knobs.seatOk}석 = {Math.round(r.seats)}석 사다리{knobs.salesX !== 1 ? ` × 매출 ${knobs.salesX}배` : ''}), 고정비 <span className="tabular-nums text-neutral-100">{eok2(r.fixed)}</span>
          {changed && <span className="text-neutral-500">. 라이브 {eok2(b.sales)}, 고정비 {eok2(b.fixed)}</span>}
        </p>
      </Panel>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Tile label="전사 손익분기" value={`${r.beAll}%`} full={`${r.beAll}%`} delta={delta(r.beAll, b.beAll, 'low')} note={`고정비 ÷ 목표 매출. 라이브 ${b.beAll}%${now != null ? `, 지금 매출 기준 ${now}%` : ''}`} hint="전사 손익분기: 고정비 합 ÷ 목표 매출입니다. 마진율이 이보다 낮으면 영업 적자입니다." tipAlign="left" />
        <Tile label="가중 하한" value={`${r.wFloor}%`} full={`${r.wFloor}%`} delta={delta(r.wFloor, b.wFloor, 'none')} note={`구간 하한의 매출 가중. 라이브 ${b.wFloor}%`} />
        <Tile label="가중 목표" value={`${r.wGoal}%`} full={`${r.wGoal}%`} delta={delta(r.wGoal, b.wGoal, 'none')} note={`구간 목표의 매출 가중. 라이브 ${b.wGoal}%`} />
        <Tile label="영업이익률 (목표 마진)" value={`${r.opRate}%`} full={`${r.opRate}%`} delta={delta(r.opRate, b.opRate, 'high')} note={`전 구간이 목표 마진일 때 영업이익 ${eok2(r.op)}. 라이브 ${b.opRate}%`} hint="영업이익률: (목표 매출 × 가중 목표 − 고정비) ÷ 목표 매출입니다. 가중 목표는 소수 한 자리, 영업이익은 만 원 아래 버림(주간 리포트 회사 목표와 같은 계산)입니다." />
      </div>

      <Panel title="구간별 손익분기, 하한, 목표" sub="막대는 목표 마진, 빨간 점선은 손익분기(이 아래면 적자), 주황 눈금은 하한(이 아래면 결재, 300만 미만은 최소 마진)">
        <div className="space-y-2.5">
          {bars.map((x) => (
            <div key={x.label} className="grid grid-cols-[1fr_auto] items-center gap-3 text-xs sm:grid-cols-[9rem_1fr]">
              <span className={x.sub ? 'pl-3 text-neutral-500' : 'text-neutral-300'}>{x.label}<span className="block text-neutral-600">{x.note}</span></span>
              <span className="relative h-6 rounded-r bg-neutral-800/60 max-sm:col-span-2">
                {x.goal != null && <span className={`flex h-6 items-center justify-end rounded-r pr-1.5 text-[11px] font-medium tabular-nums ${BAND_TONE[x.i]} ${BAND_TEXT[x.i]} ${x.sub ? 'opacity-50' : ''}`} style={{ width: at(x.goal) }}>{x.sub ? '' : `${x.goal}%`}</span>}
                {x.floor != null && <i className="absolute -top-1 h-8 w-1 rounded-sm bg-amber-400" style={{ left: at(x.floor) }} title={`하한 ${x.floor}%`} />}
                {x.be != null && (
                  <span className="absolute -inset-y-1.5 border-l-2 border-dashed border-red-400" style={{ left: at(x.be) }}>
                    <b className="absolute left-1.5 top-1/2 -translate-y-1/2 whitespace-nowrap rounded bg-neutral-950/85 px-1 text-[11px] font-medium text-red-300">손익분기 {x.be}%</b>
                  </span>
                )}
              </span>
            </div>
          ))}
          <p className="text-xs text-neutral-500 sm:pl-[9.75rem]"><i className="mr-1 inline-block h-2.5 w-4 rounded-sm bg-blue-500 align-middle" />목표 <i className="ml-3 mr-1 inline-block h-2.5 w-1 rounded-sm bg-amber-400 align-middle" />하한 <i className="ml-3 mr-1 inline-block h-2.5 border-l-2 border-dashed border-red-400 align-middle" />손익분기</p>
        </div>
        <Table head={['구간', '매출 비중', '손익분기', '운영 리소스(석)', '영업·경영지원 인건비', '인건비 제외 고정비', '하한', '목표', '라이브 손익분기', '라이브 하한', '라이브 목표']} tips={[undefined, undefined,
          '손익분기: 오른쪽 세 칸(올림 전 값)의 합을 1%p 올림한 값입니다. 그래서 세 칸 합보다 1%p 안쪽으로 클 수 있습니다.',
          '운영 리소스(석): 운영 인건비 중 이 구간이 쓰는 석 몫 ÷ 구간 매출입니다. 석 = 건수 × 건당 크리에이터 × 운영 개월입니다.',
          '영업·경영지원 인건비: (영업 인건비 × 공수 가중 몫 + 경영지원팀 인건비 × 건수 몫) ÷ 구간 매출입니다.',
          '인건비 제외 고정비: 인건비 밖 나머지 고정비 ÷ 전체 매출입니다. 매출 비례로 나눠 모든 구간이 같습니다.']}
          foot={<tr><td className={tdl}>전사</td><td className={td}>100%</td><td className={td}>{r.beAll}%</td><td className={td}>{part(r.allOps)}</td><td className={td}>{part(r.allStaff)}</td><td className={td}>{part(r.beOther)}</td><td className={td} colSpan={5} /></tr>}>
          {/* 줄은 평평한 배열로(AutoSort 가 tr 단위로 정렬) */}
          {MARGIN_BANDS.flatMap((m, i) => [
              <tr key={m.lo} className="border-t border-neutral-800">
                <td className={tdl}>{m.label}</td>
                <td className={td}>{(r.revShare[i] * 100).toFixed(1)}%</td>
                {(['be', 'floor', 'goal'] as const).flatMap((k) => [
                  <td key={k} className={td} data-sort={r[k][i] ?? ''}>{pct(r[k][i])} <span className="text-neutral-500">{diff(r[k][i], live[k][i])}</span></td>,
                  ...(k === 'be' ? [r.beOps[i], r.beStaff[i], r.be[i] == null ? null : r.beOther].map((x, j) => <td key={`p${j}`} className={td} data-sort={x ?? ''}>{part(x)}</td>) : []),
                ])}
                {(['be', 'floor', 'goal'] as const).map((k) => <td key={k} className={`${td} text-neutral-500`}>{pct(live[k][i])}</td>)}
              </tr>,
              ...(i === 0 ? r.small : []).map((s, j) => (
                <tr key={s.label} className="text-neutral-500">
                  <td className={`${tdl} pl-4`}>· {s.label} <span className="text-neutral-600">건수 {Math.round(s.share * 100)}%</span></td>
                  <td className={td} data-sort="" />
                  <td className={td} data-sort={s.be}>{pct(s.be)} <span className="text-neutral-600">{diff(s.be, live.small[j])}</span></td>
                  {[s.ops, s.staff, r.beOther].map((x, k) => <td key={k} className={td} data-sort={x}>{part(x)}</td>)}
                  <td className={td} data-sort="" /><td className={td} data-sort="" />
                  <td className={td}>{pct(live.small[j])}</td><td className={td} data-sort="" /><td className={td} data-sort="" />
                </tr>
              )),
          ])}
        </Table>
      </Panel>

      <details className="text-xs text-neutral-500">
        <summary className="cursor-pointer select-none text-neutral-400 hover:text-neutral-200">계산 방법</summary>
        <div className="mt-1">
          <Notes items={[
            '사다리: 운영 인원 × 1인 적정 석 = 석. 석을 구간 비중 × 건당 크리에이터 × 운영 기간으로 나누면 월 안건, × 건당 공급가(× 매출 배수)면 목표 매출입니다.',
            '구간 손익분기 = 구간에 나눈 고정비 ÷ 구간 매출. 운영 인건비는 석, 영업 인건비는 건수 × 공수 가중, 경영지원팀 인건비는 건수, 나머지 고정비는 매출로 나눕니다.',
            '하한, 목표 = 구간 손익분기 + 정해진 몫, 1%p 단위 올림. 300만 미만은 최소 마진과 가격표 마진으로 고정하고, 그 때문에 모자라는 금액을 나머지 세 구간 매출로 나눠 얹습니다.',
            '300만 미만 1인, 다인 손익분기는 건당 크리에이터와 건당 공급가가 다른 두 묶음의 안건 하나 기준 값입니다(표시만, 하한과 목표는 300만 미만 줄 그대로).',
            '기본값(칸을 건드리지 않은 상태)은 주간 리포트의 구간 선과 같습니다. 이 화면은 계산만 하고 결재선, 봇, 계약 DB를 바꾸지 않습니다.',
          ]} />
        </div>
      </details>
    </div>
  )
}

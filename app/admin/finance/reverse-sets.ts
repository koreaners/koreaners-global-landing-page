// 리소스 역산 한눈에 보기, 단계별 보기에 넘길 값 두 벌(page.tsx ReverseLive 가 씀, 순수 함수)
import { atMix, bandGaps, reverseCap, ROTATE, TARGET_MIX, type Band } from '@/lib/finance/model'
import { loadOk } from './colors'
import { eok, won2 } from './ui'
import type { StepSet } from './reverse-steps'

// 구간 색: 크기 순서라 한 색의 진하기 단계(dataviz 순차). 어두운 테마는 큰 구간이 밝게, 밝은 테마는 큰 구간이 진하게
export const BAND_TONE = ['bg-blue-700 light:bg-blue-200', 'bg-blue-500 light:bg-blue-400', 'bg-blue-300 light:bg-blue-600', 'bg-blue-100 light:bg-blue-800']
// 칸 안 % 글자: 밝은 테마가 neutral 을 뒤집어 흰색과 blue-950 으로 고정
export const BAND_TEXT = ['text-white light:text-blue-950', 'text-white light:text-blue-950', 'text-blue-950 light:text-white', 'text-blue-950 light:text-white']

// 월 매출 합계는 소수 두 자리(주간 보고서 목표 「3.99억」과 같은 숫자로 읽히게)
const eok2 = (n: number) => (Math.abs(n) >= 1e8 ? `${(n / 1e8).toFixed(2)}억` : won2(n))

/** 적정(1인 loadOk(cap)명) 한 벌이 목표, 상한(1인 cap명) 한 벌은 보조 줄(인혁 261203 「75%로 병기」). 부족분은 벌마다 목표 − 지금(nowSales, 구간 월 매출) */
export function ladderSets(bands: Band[], nowSales: number[], cap: number, team: number, label: (b: Band) => string): { ok: StepSet; hi: StepSet } | null {
  const goal = atMix(bands, TARGET_MIX)
  const set = (c: number): StepSet | null => {
    const p = c * team
    const gs = bandGaps(bands, TARGET_MIX, p, 9), max = reverseCap(goal, p)
    if (!gs || !max) return null
    const goalMax = Math.max(...gs.map((g) => g.goal.supply))
    const sb = gs.map((g, i) => {
      const hpd = bands[i].n ? bands[i].heads / bands[i].n : 0
      const gapV = Math.max(0, g.goal.supply - nowSales[i])
      return {
        label: label(bands[i]), tone: BAND_TONE[i], text: BAND_TEXT[i], heads: g.goal.heads, hpd, rot: ROTATE[i], mix: TARGET_MIX[i], slots: hpd * ROTATE[i], seats: g.goal.heads * ROTATE[i], deals: g.goal.n,
        perDeal: bands[i].n ? won2(bands[i].supply / bands[i].n) : '-', sales: eok(g.goal.supply), salesPct: goalMax ? (100 * g.goal.supply) / goalMax : 0,
        now: eok(nowSales[i]), nowPct: goalMax ? Math.min(100, (100 * nowSales[i]) / goalMax) : 0, nowRatio: g.goal.supply ? nowSales[i] / g.goal.supply : 0, gap: eok(gapV), gapV,
      }
    })
    return { cap: c, pool: p, deals: max.deals, total: eok2(gs.reduce((a, g) => a + g.goal.supply, 0)), short: eok(sb.reduce((a, b) => a + b.gapV, 0)), bands: sb }
  }
  const ok = set(loadOk(cap)), hi = set(cap)
  return ok && hi ? { ok, hi } : null
}

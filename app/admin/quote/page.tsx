import { readTrend } from '../finance/funnel-trend'
import { CleanForm } from '../finance/auto-form'
import { Notes, Panel, Tile, won, won2 } from '../finance/ui'
import { BANDS, dealLine, MARGIN_BANDS, minSupply, type DealK } from '@/lib/finance/model'

// 견적 계산기(인혁 261216): 안건 하나의 손익분기, 하한, 목표와 견적. 상수는 주간 리포트 추이 파일 band_lines.deal(brain deal_lines)에서만 읽음.
// 관리자 전용(proxy gate: exec 는 /admin/finance 밖으로 못 옴)
export const dynamic = 'force-dynamic'

// s 공급가, c 예상 섭외비, n 인원, m 운영 기간(월)
type Search = { s?: string; c?: string; n?: string; m?: string }
// 숫자만 받음(쉼표 허용). 비면 null, 「1천만」, 「-5」, 「미정」처럼 숫자가 아니면 'bad'(글자를 지워 다른 값으로 계산하지 않음)
const parse = (v: string | undefined, dec = false): number | null | 'bad' => {
  const t = (v ?? '').trim().replace(/,/g, '')
  if (!t) return null
  return (dec ? /^\d+(\.\d+)?$/ : /^\d+$/).test(t) ? Number(t) : 'bad'
}
const pct = (x: number | null) => (x == null ? '-' : `${x}%`)
const input = 'w-full rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm tabular-nums text-neutral-100 placeholder:text-neutral-600 focus:border-neutral-500 focus:outline-none'

export default async function QuotePage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Search
  const trend = await readTrend().catch(() => null)
  const k: DealK | undefined = trend?.band_lines?.deal
  const raw = { s: parse(sp.s), c: parse(sp.c), n: parse(sp.n), m: parse(sp.m, true) }
  const bad = ([['s', '공급가'], ['c', '예상 섭외비'], ['n', '인원'], ['m', '운영 기간']] as const)
    .filter(([f]) => raw[f] === 'bad' || (f !== 'n' && raw[f] === 0)).map(([, label]) => label) // 인원만 0 허용(연장 전용)
  const zero = (['s', 'c', 'm'] as const).some((f) => raw[f] === 0)
  const val = (x: number | null | 'bad') => (bad.length || x === 'bad' ? null : x)
  const supply = val(raw.s), cost = val(raw.c), heads = val(raw.n), months = val(raw.m)

  if (!k)
    return (
      <div className="space-y-2 rounded-xl border border-amber-900 bg-amber-950/30 p-6">
        <h1 className="text-base font-semibold text-amber-200">견적 계산기 상수가 아직 없습니다</h1>
        <p className="text-sm text-amber-100/80">주간 리포트 추이 파일에 안건별 하한 상수(band_lines.deal)가 실리면 표시됩니다. brain 주간 잡이 새 버전으로 한 번 돈 뒤 새로고침하십시오.</p>
      </div>
    )

  const quote = cost != null && heads != null ? minSupply(k, cost, heads, months, 'goal') : null
  const lowest = cost != null && heads != null ? minSupply(k, cost, heads, months, 'floor') : null
  const base = supply ?? quote ?? lowest // 선을 보여 줄 공급가: 입력 공급가, 없으면 견적
  const line = base != null && heads != null ? dealLine(k, base, heads, months) : null
  const budget = base != null && line ? Math.max(0, Math.round(base * (1 - line.floor / 100))) : null
  const small = line?.band === 0
  const over = line != null && line.floor >= 100
  const asked = !bad.length && (supply != null || cost != null)
  const at3 = heads != null ? dealLine(k, BANDS[1], heads, months) : null // 같은 조건을 300만으로 받을 때(교차 리뷰 #4)
  const unitShort = small && supply != null && heads != null && supply < heads * k.unit // 300만 미만 1인 기준 미달
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold text-neutral-50">견적 계산기</h1>
        <div className="text-xs text-neutral-500">안건 하나의 손익분기, 하한(결재선), 목표 마진과 견적을 계산합니다. 상수는 주간 리포트(운영 {trend?.band_lines?.n}명 기준)</div>
      </div>

      <Panel title="안건 입력" sub="공급가나 예상 섭외비 중 하나는 꼭 넣습니다. 금액은 부가세 제외 원화">
        <CleanForm action="/admin/quote" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <label className="space-y-1 text-xs text-neutral-400">공급가(원)<input name="s" defaultValue={sp.s} inputMode="numeric" placeholder="예: 10,000,000" className={input} /></label>
          <label className="space-y-1 text-xs text-neutral-400">예상 섭외비(원)<input name="c" defaultValue={sp.c} inputMode="numeric" placeholder="크리에이터, 외주 원가" className={input} /></label>
          <label className="space-y-1 text-xs text-neutral-400">크리에이터 인원(명)<input name="n" defaultValue={sp.n} inputMode="numeric" placeholder="계약 인원" className={input} /></label>
          <label className="space-y-1 text-xs text-neutral-400">운영 기간(개월)<input name="m" defaultValue={sp.m} inputMode="decimal" placeholder="비우면 구간 평균" className={input} /></label>
          <div className="flex items-end">
            <button type="submit" className="w-full rounded-md bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-900 hover:bg-white">계산</button>
          </div>
        </CleanForm>
      </Panel>

      {bad.length > 0 && (
        <p className="rounded-md border border-red-900 bg-red-950/40 px-3 py-2 text-sm text-red-200">{bad.join(', ')}: 숫자만 넣으십시오(쉼표 가능, 예: 10,000,000). 「1천만」 같은 한글 단위, 음수, 「미정」은 계산하지 않습니다{zero ? '. 공급가, 섭외비, 운영 기간은 0보다 커야 합니다' : ''}.</p>
      )}
      {asked && heads == null && (
        <p className="rounded-md border border-amber-900 bg-amber-950/30 px-3 py-2 text-sm text-amber-200">크리에이터 인원을 넣으십시오. 안건 하한과 300만 미만 1인 기준이 인원으로 정해집니다(연장만 있는 계약은 0).</p>
      )}
      {asked && heads != null && line && base != null && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Tile label="구간" value={MARGIN_BANDS[line.band].label} full={MARGIN_BANDS[line.band].label}
              note={`${supply != null ? '입력 공급가' : '목표 견적'} ${won(base)} 기준${small ? ', 300만 미만 규칙' : `, 인원 ${heads}명, 운영 ${line.months}개월${line.avg ? '(구간 평균)' : ''}`}`} />
            <Tile label="안건 손익분기" value={pct(line.be)} full={pct(line.be)} note={small ? '300만 미만은 안건별 계산 없음' : '고정비 몫 ÷ 공급가'} />
            <Tile label="하한 (결재선)" value={pct(line.floor)} full={pct(line.floor)} note={small ? '바닥' : '이 아래는 결재'} />
            <Tile label="목표" value={pct(line.goal)} full={pct(line.goal)} note={small ? '가격표' : '영업이익 목표 마진'} />
          </div>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Tile label="견적 (목표 마진)" value={quote != null ? won2(quote) : '-'} full={quote != null ? won(quote) : '-'}
              note={cost == null ? '예상 섭외비를 넣으면 계산' : quote == null ? '산출 불가: 어느 공급가에서도 목표 마진이 안 남음' : `섭외비 ${won(cost)} ÷ (1 − 목표)`} />
            <Tile label="최저 견적 (하한)" value={lowest != null ? won2(lowest) : '-'} full={lowest != null ? won(lowest) : '-'}
              note={cost == null ? '예상 섭외비를 넣으면 계산' : lowest == null ? '산출 불가: 어느 공급가에서도 하한이 안 남음' : `섭외비 ${won(cost)} ÷ (1 − 하한)${lowest < BANDS[1] ? `, 인원 × 1인 ${won2(k.unit)} 이상` : ''}. 이보다 낮으면 결재`} />
            <Tile label="섭외 예산" value={won2(budget ?? 0)} full={won(budget)} note={over ? '하한이 100% 이상이라 0원: 인원이나 기간을 줄이거나 공급가를 올려야 함' : `공급가 ${won(base)} × (1 − 하한 ${line.floor}%)`} />
          </div>
          {unitShort && (
            <p className="rounded-md border border-red-900 bg-red-950/40 px-3 py-2 text-sm text-red-200">공급가 {won(supply)}가 1인 기준(인원 {heads}명 × {won2(k.unit)} = {won(heads! * k.unit)})보다 낮습니다.</p>
          )}
          {supply != null && lowest != null && supply < lowest && (
            <p className="rounded-md border border-red-900 bg-red-950/40 px-3 py-2 text-sm text-red-200">입력 공급가 {won(supply)}가 최저 견적 {won(lowest)}보다 낮습니다. 이 섭외비로는 하한 아래라 결재가 필요합니다.</p>
          )}
          {small && (
            <p className="rounded-md border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm text-neutral-300">
              300만 미만은 안건별 계산 대신 바닥 {k.small[0]}%, 가격표 {k.small[1]}%를 씁니다. 1인 {won2(k.unit)} 기준도 함께 봅니다{heads ? `(${heads}명이면 ${won2(k.unit * heads)})` : ''}. 최저 견적은 이 기준을 넣어 계산합니다.
              {at3 && <> 같은 조건(인원 {heads}명, 운영 {at3.months}개월{at3.avg ? '(구간 평균)' : ''})을 공급가 300만으로 받으면 하한 {at3.floor}%, 섭외 예산 {won(Math.max(0, Math.round(BANDS[1] * (1 - at3.floor / 100))))}입니다.</>}
            </p>
          )}
        </>
      )}

      <details className="text-xs text-neutral-500">
        <summary className="cursor-pointer select-none text-neutral-400 hover:text-neutral-200">계산 방법</summary>
        <div className="mt-1">
          <Notes items={[
            '안건 손익분기는 이 안건이 가져가는 고정비 몫(운영은 인원 × 운영 기간, 영업과 경영지원은 건당, 나머지는 매출 비례) ÷ 공급가입니다. 300만 이상만 안건별로 계산합니다.',
            '하한(결재선)과 목표는 손익분기에 정해진 몫을 더한 값이고, 1%p 단위로 올립니다. 상수와 식은 노션 「영업이익 목표와 계약 금액 구간별 목표 마진」에 있고 화면 값은 주간 리포트에서 읽습니다.',
            '견적 = 섭외비 ÷ (1 − 목표), 최저 견적 = 섭외비 ÷ (1 − 하한). 선이 공급가에 따라 바뀌어 조건을 맞추는 가장 작은 공급가(1,000원 단위)를 찾습니다.',
            '섭외 예산 = 공급가 × (1 − 하한). 정산 봇 관문 2, 광고주 계약 카드와 같은 식입니다.',
          ]} />
        </div>
      </details>
    </div>
  )
}

import { createAdminClient } from '@/lib/supabase/admin'
import { REPORTS_BUCKET, type FunnelTrend } from '@/lib/reports'
import { CleanForm } from '../finance/auto-form'
import { Notes, Panel, Tile, won, won2 } from '../finance/ui'
import { adminRole } from '@/lib/supabase/role'
import { BANDS, bandOf, dealLine, MARGIN_BANDS, minSupply, type DealK } from '@/lib/finance/model'

// 견적 계산기(인혁 261216). 결재선과 견적은 구간 선(주간 리포트 추이 파일 band_lines.floor, goal), 결재 카드와 같은 기준(결정 2).
// 역할(결정 5): admin 은 안건 손익분기와 고정비 반영 적자 표시까지, creator_finance(영업, PM)는 구간 기준 견적과 최저가만. 안건 식 상수(band_lines.deal)는 admin 화면에서만 씀
// 들어오는 역할은 proxy gate(lib/admin-gate.ts): admin, creator_finance
export const dynamic = 'force-dynamic'

// 구간 선은 band-lines.json(추이 파일 band_lines 사본, 같은 주간 잡이 올림)에서. 버킷 읽기 정책은 admin, exec 만이라 creator_finance 도 읽게 서버에서 서비스 키로 읽음.
// 서버 컴포넌트라 브라우저로는 렌더한 값만 감(PM 화면엔 안건 식 값 없음)
async function readLines(): Promise<FunnelTrend['band_lines'] | null> {
  const { data, error } = await createAdminClient().storage.from(REPORTS_BUCKET).download('band-lines.json')
  if (error) console.error('band-lines 읽기 실패', error.message)
  return data ? (JSON.parse(await data.text()).band_lines ?? null) : null
}

// s 공급가, c 예상 섭외비, n 인원, m 운영 기간(월, 어드민만)
type Search = { s?: string; c?: string; n?: string; m?: string }
// 숫자만 받음(쉼표 허용). 비면 null, 「1천만」, 「-5」, 「미정」처럼 숫자가 아니면 'bad'(글자를 지워 다른 값으로 계산하지 않음)
const parse = (v: string | undefined, dec = false): number | null | 'bad' => {
  const t = (v ?? '').trim().replace(/,/g, '')
  if (!t) return null
  return (dec ? /^\d+(\.\d+)?$/ : /^\d+$/).test(t) ? Number(t) : 'bad'
}
const pct = (x: number | null) => (x == null ? '-' : `${x}%`)
// 라벨과 입력 칸 간격은 정산 마스터 카드(Tile)의 라벨, 값 간격(gap-3). space-y 는 라벨 글자(텍스트 노드)에 안 먹어 칸이 붙었음(인혁 261216)
const field = 'flex flex-col gap-3 text-xs text-neutral-400'
const input = 'w-full rounded-md border border-neutral-700 bg-neutral-950 px-3 py-2 text-sm tabular-nums text-neutral-100 placeholder:text-neutral-600 focus:border-neutral-500 focus:outline-none'

export default async function QuotePage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Search
  const admin = (await adminRole()) === 'admin'
  const L = await readLines().catch(() => null)
  const k: DealK | undefined = L?.deal
  const raw = { s: parse(sp.s), c: parse(sp.c), n: parse(sp.n), m: admin ? parse(sp.m, true) : null }
  const bad = ([['s', '공급가'], ['c', '예상 섭외비'], ['n', '인원'], ['m', '운영 기간']] as const)
    .filter(([f]) => raw[f] === 'bad' || (f !== 'n' && raw[f] === 0)).map(([, label]) => label) // 인원만 0 허용(연장 전용)
  const zero = (['s', 'c', 'm'] as const).some((f) => raw[f] === 0)
  const val = (x: number | null | 'bad') => (bad.length || x === 'bad' ? null : x)
  const supply = val(raw.s), cost = val(raw.c), heads = val(raw.n), months = val(raw.m)

  if (!L || !k)
    return (
      <div className="space-y-2 rounded-xl border border-amber-900 bg-amber-950/30 p-6">
        <h1 className="text-base font-semibold text-amber-200">견적 계산기 상수가 아직 없습니다</h1>
        <p className="text-sm text-amber-100/80">주간 리포트 추이 파일에 구간 선이 실리면 표시됩니다. 주간 리포트가 새 버전으로 한 번 돈 뒤 새로고침하십시오.</p>
      </div>
    )

  const at = (line: 'floor' | 'goal') => (s: number) => L[line][bandOf(s)]
  const quote = cost != null && heads != null ? minSupply(at('goal'), cost, heads, k.unit) : null
  const lowest = cost != null && heads != null ? minSupply(at('floor'), cost, heads, k.unit) : null
  const base = supply ?? quote ?? lowest // 선을 보여 줄 공급가: 입력 공급가, 없으면 견적
  const band = base != null ? bandOf(base) : null
  const floor = band != null ? L.floor[band] : null, goal = band != null ? L.goal[band] : null
  const budget = base != null && floor != null ? Math.round(base * (1 - floor / 100)) : null
  const small = band === 0
  const asked = !bad.length && (supply != null || cost != null)
  const unitShort = small && supply != null && heads != null && supply < heads * k.unit // 300만 미만 1인 기준 미달
  // 어드민만(결정 3, 4): 안건 손익분기(인원 × 기간 석 기반)와 안건 하한(최저선 = 300만 미만 바닥), 마진이 손익분기보다 낮으면 고정비 반영 적자
  const deal = admin && base != null && heads != null && !small ? dealLine(k, base, heads, months) : null
  const dealFloor = deal ? Math.max(k.small[0], deal.floor) : null
  const margin = base != null && cost != null ? Math.round(((base - cost) / base) * 1000) / 10 : null
  const deficit = deal?.be != null && margin != null && margin < deal.be
  return (
    <div className="space-y-6">
      <div className="space-y-1">
        <h1 className="text-xl font-semibold text-neutral-50">견적 계산기</h1>
        <div className="text-xs text-neutral-500">공급가 구간의 하한(결재선), 목표 마진으로 견적과 최저 견적을 계산합니다. 결재 카드와 같은 기준이고 값은 주간 리포트(운영 {L.n}명 기준)</div>
      </div>

      <Panel title="안건 입력" sub="공급가나 예상 섭외비 중 하나는 꼭 넣습니다. 금액은 부가세 제외 원화">
        <CleanForm action="/admin/quote" className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${admin ? 'xl:grid-cols-5' : 'xl:grid-cols-4'}`}>
          <label className={field}>공급가(원)<input name="s" defaultValue={sp.s} inputMode="numeric" placeholder="예: 10,000,000" className={input} /></label>
          <label className={field}>예상 섭외비(원)<input name="c" defaultValue={sp.c} inputMode="numeric" placeholder="크리에이터, 외주 원가" className={input} /></label>
          <label className={field}>크리에이터 인원(명)<input name="n" defaultValue={sp.n} inputMode="numeric" placeholder="계약 인원" className={input} /></label>
          {admin && <label className={field}>운영 기간(개월)<input name="m" defaultValue={sp.m} inputMode="decimal" placeholder="비우면 구간 평균" className={input} /></label>}
          <div className="flex items-end">
            <button type="submit" className="w-full rounded-md bg-neutral-100 px-4 py-2 text-sm font-medium text-neutral-900 hover:bg-white">계산</button>
          </div>
        </CleanForm>
      </Panel>

      {bad.length > 0 && (
        <p className="rounded-md border border-red-900 bg-red-950/40 px-3 py-2 text-sm text-red-200">{bad.join(', ')}: 숫자만 넣으십시오(쉼표 가능, 예: 10,000,000). 「1천만」 같은 한글 단위, 음수, 「미정」은 계산하지 않습니다{zero ? `. 공급가, 섭외비${admin ? ', 운영 기간' : ''}은 0보다 커야 합니다` : ''}.</p>
      )}
      {asked && heads == null && (
        <p className="rounded-md border border-amber-900 bg-amber-950/30 px-3 py-2 text-sm text-amber-200">크리에이터 인원을 넣으십시오. 300만 미만 1인 기준이 인원으로 정해집니다(연장만 있는 계약은 0).</p>
      )}
      {asked && heads != null && base != null && band != null && (
        <>
          <div className="space-y-3">
            <p className="text-xs text-neutral-500">아래 여섯 칸은 인원과 무관한 구간 기준입니다(결재 카드와 같음). 인원은 300만 미만 1인 기준에만 씁니다{admin ? '. 인원에 따른 차이는 맨 아래 고정비 반영의 안건 손익분기에서 봅니다' : ''}.</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Tile label="구간" value={MARGIN_BANDS[band].label} full={MARGIN_BANDS[band].label} note={`${supply != null ? '입력 공급가' : '목표 견적'} ${won(base)} 기준`} />
              <Tile label="하한 (결재선)" value={pct(floor)} full={pct(floor)} note={small ? '바닥, 이 아래는 결재' : '이 아래는 결재'} />
              <Tile label="목표" value={pct(goal)} full={pct(goal)} note={small ? '가격표' : '영업이익 목표 마진'} />
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Tile label="견적 (목표 마진)" value={quote != null ? won2(quote) : '-'} full={quote != null ? won(quote) : '-'}
                note={cost == null ? '예상 섭외비를 넣으면 계산' : quote == null ? '산출 불가' : `섭외비 ${won(cost)} ÷ (1 − 목표)`} />
              <Tile label="최저 견적 (하한)" value={lowest != null ? won2(lowest) : '-'} full={lowest != null ? won(lowest) : '-'}
                note={cost == null ? '예상 섭외비를 넣으면 계산' : lowest == null ? '산출 불가' : `섭외비 ${won(cost)} ÷ (1 − 하한)${lowest < BANDS[1] ? `, 인원 × 1인 ${won2(k.unit)} 이상` : ''}. 이보다 낮으면 결재`} />
              <Tile label="섭외 예산" value={won2(budget ?? 0)} full={won(budget)} note={`공급가 ${won(base)} × (1 − 하한 ${floor}%)`} />
            </div>
          </div>
          {unitShort && (
            <p className="rounded-md border border-red-900 bg-red-950/40 px-3 py-2 text-sm text-red-200">공급가 {won(supply)}가 1인 기준(인원 {heads}명 × {won2(k.unit)} = {won(heads * k.unit)})보다 낮습니다.</p>
          )}
          {supply != null && lowest != null && supply < lowest && (
            <p className="rounded-md border border-red-900 bg-red-950/40 px-3 py-2 text-sm text-red-200">입력 공급가 {won(supply)}가 최저 견적 {won(lowest)}보다 낮습니다. 이 섭외비로는 하한 아래라 결재가 필요합니다.</p>
          )}
          {small && (
            <p className="rounded-md border border-neutral-800 bg-neutral-900 px-3 py-2 text-sm text-neutral-300">
              300만 미만은 1인 {won2(k.unit)} 기준도 함께 봅니다{heads ? `(${heads}명이면 ${won2(k.unit * heads)})` : ''}. 같은 조건을 공급가 300만으로 받으면 하한 {L.floor[1]}%, 섭외 예산 {won(Math.round(BANDS[1] * (1 - L.floor[1] / 100)))}입니다.
            </p>
          )}
          {admin && (
            <Panel title="고정비 반영 (어드민만)" sub="결재는 위 구간 하한 기준입니다. 아래 적자 판정은 결재를 막지 않고 어드민에게만 보입니다">
              {small ? (
                <p className="text-sm text-neutral-400">300만 미만은 안건별 계산 대신 운영비(인원 × 1인 운영비)를 뺀 마진으로 정산 봇이 어드민에게 알립니다.</p>
              ) : deal && (
                <>
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <Tile label="안건 손익분기" value={pct(deal.be)} full={pct(deal.be)} note={`인원 ${heads}명, 운영 ${deal.months}개월${deal.avg ? '(구간 평균)' : ''}`} />
                    <Tile label="안건 하한" value={pct(dealFloor)} full={pct(dealFloor)} note={`손익분기 + 정해진 몫, 최저 ${k.small[0]}%`} />
                    <Tile label="마진" value={margin != null ? `${margin}%` : '-'} full={margin != null ? `${margin}%` : '-'} note={cost == null ? '예상 섭외비를 넣으면 계산' : deficit ? '고정비 반영 적자' : '손익분기 이상'} />
                  </div>
                  {deficit && (
                    <p className="mt-3 rounded-md border border-red-900 bg-red-950/40 px-3 py-2 text-sm text-red-200">고정비를 반영하면 적자입니다: 마진 {margin}% &lt; 안건 손익분기 {deal.be}%. 계약되면 정산 봇이 어드민에게 한 번 알립니다.</p>
                  )}
                </>
              )}
            </Panel>
          )}
        </>
      )}

      <details className="text-xs text-neutral-500">
        <summary className="cursor-pointer select-none text-neutral-400 hover:text-neutral-200">계산 방법</summary>
        <div className="mt-1">
          <Notes items={[
            '하한(결재선)과 목표는 공급가 구간마다 정해진 값이고, 결재 카드(크리에이터 계약 관문, 광고주 계약 카드)와 같습니다. 값은 주간 리포트에서 읽습니다.',
            '견적 = 섭외비 ÷ (1 − 목표), 최저 견적 = 섭외비 ÷ (1 − 하한). 구간이 공급가에 따라 바뀌어 조건을 맞추는 가장 작은 공급가(1,000원 단위)를 찾습니다.',
            '섭외 예산 = 공급가 × (1 − 하한). 계약 등록 때 한 번 계산해 계약 DB에 고정합니다.',
            ...(admin ? ['안건 손익분기는 이 안건이 가져가는 고정비 몫(운영은 인원 × 운영 기간, 영업과 경영지원은 건당, 나머지는 매출 비례) ÷ 공급가입니다. 300만 이상만 계산합니다. 상수와 식은 노션 「영업이익 목표와 계약 금액 구간별 목표 마진」에 있습니다.'] : []),
          ]} />
        </div>
      </details>
    </div>
  )
}

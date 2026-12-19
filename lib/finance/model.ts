// 관리자 대시보드 집계 (설계: 볼트 work/261010-설계-관리자대시보드).
// 순수 함수만 둔다. node 로 바로 돌리는 점검(model.check.mjs)이 이 파일을 타입만 지워 읽으므로
// enum, namespace 같은 지울 수 없는 문법과 런타임 import 는 쓰지 않는다.
import type { FunnelTrend, LoadDeal, People, PersonItem } from '../reports'

export type Currency = 'KRW' | 'JPY' | 'USD' | 'CNY'

export type Contract = {
  id: string
  code: string
  brand: string
  corp: string
  owner: string
  isExpense: boolean
  excluded?: boolean // Contract DB 「매출 제외」: 코리너스 매출이 아닌 계약(에츠코 직접 계약, 중복 코드). 매출, 받을 돈에서 뺌
  noPayout?: boolean // Contract DB 「크리에이터 지급 없음」: 크리에이터 비용이 원래 없는 계약. 지급 연결이 없어도 원가 0으로 마진에 넣고 원가 덜 붙음, 지급 연결 없음에서 뺌(인혁 261105)
  method: string | null // 정산 방식
  supplyKrw: number | null // 공급가(원)
  supplyJpy: number | null // 공급가(엔)
  totalKrw?: number | null // 합계(원), 부가세 포함 실제 입금액
  totalJpy?: number | null // 합계(엔)
  vatKrw?: number | null // 부가세(원)
  voucher?: string | null // 수출바우처(중진공, KOTRA): 기관이 공급가만 내고 고객사가 부가세를 따로 냄
  preText: string // 선금 금액(글)
  postText: string // 잔금 금액(글)
  preDate: string | null // 선금 입금일
  postDate: string | null // 잔금 입금일
  preDue: string | null // 선금 정산일(입금 예정)
  postDue: string | null // 잔금 정산일(입금 예정)
  contractDate: string | null
  startDate: string | null
  link: string | null
  unsigned?: boolean // 봇 광고주 계약 서명 전(제목 「(서명 전) 」, 코드 없음). 캘린더에 따로 표시(Leo 261026)
  dueGuess?: boolean // 비고에 「정산일 임의」: 정산일을 모르는 계약에 임의로 넣은 날(수출바우처 계약월 +2달 말일 등, Leo 261026). 캘린더 색을 따로, 날짜가 지나면 확정 정산일과 같이 「예정일 지남」(인혁 261120)
  twikr?: boolean // 비고에 「공급자 트위커」: 대금이 트위커 국민 계좌로 가는 계약. 코리너스 받을 돈, 자금 캘린더 들어옴에서 뺌(매출은 그대로, 인혁 261105)
  supplyUsd?: number | null // 공급가(달러), 운영 대시보드 시트 행만
  currency?: Currency | null // Contract DB 통화 칸(매출 통화별 나눔용, 금액은 공급가(원) 그대로)
  source?: 'sheet' // Contract DB에 없어 운영 대시보드 시트에서 읽은 행(코드 받기와 코드 대조 전 임시)
  supplyFrom?: 'sheet' // Contract DB 공급가(원, 엔)가 둘 다 비어 같은 코드 시트 행의 계약 금액으로 채운 계약
  bundle?: string | null // Contract DB 「묶음 대표 계약」: 공급사 계약 하나가 여러 수입 계약을 덮을 때 지급이 걸린 대표 계약 id(인혁 261211)
  expectedCost?: number | null // Contract DB 「예상 원가(원)」: 크리에이터 지급 원가 예상 합계(부가세 제외). 있으면 원가 덜 붙음을 마진율 대신 이 값으로 판정(인혁 261112)
}

export type Payout = {
  id: string
  pid: number | null // 지급 ID
  name: string // 제목(영문이름)
  payeeId?: string | null // 수취인 관계(계좌). 크리에이터 묶기 기준: 이름이 바뀌어도 같은 사람(Leo 261102 UEDA FUKA = OKANO FUKA)
  status: string // 대기, 송금 가능, 모인 접수, 원화 이체 대기, 송금 완료, 보류
  currency: Currency | null
  amount: number | null // 지급액(원래 통화)
  krwBilled: number | null // 원화 청구액(모인)
  sentDate: string | null
  reqDate: string | null
  contractId: string | null // 수입 계약
  blocked: string[] // 막힌 사유
  notContract?: boolean // 계약 아님(캠페인 계약에 붙지 않는 지급, 용역비 등): 계약 연결 없는 지급에서만 뺌
  deduction?: string | null // 공제 유형: 사업소득 3.3%, 세금계산서, 해외 송금
  vat?: string | null // VAT: 포함, 별도(세금계산서 행. 별도면 지급액이 공급가라 부가세를 더해 보냄)
  creatorIds?: string[] // 크리에이터 리스트(인플루언서 DB) 관계
  note?: string // 비고. 보류 가운데 나가지 않을 행(중복, 반송 종결)을 가림
  price?: number | null // 매출 단가: 고객사가 이 크리에이터 몫으로 낸 공급가(부가세 제외, 계약 공급가 칸과 같은 통화). 크리에이터 매출 몫에 씀(Leo 261030)
  dueOn?: string | null // 송금 예정일: 정산 람다가 매일 밤 채우는 이 지급을 보내는 날(고객사 입금 전이거나 계약 연결이 없으면 빈칸)
  dueManual?: boolean // 비고에 「송금 예정일 임의」: 사람이 임의로 정한 송금 예정일(인혁 261110)
}

// 은행 원장 bank_transactions.links 한 항목(계약 연결, 정산 람다가 씀). kind 공급가, 부가세는 회차 일부 입금이고
// kind 전액이나 없음은 노션 입금일로 이미 반영된 줄. ambiguous는 한 줄이 여러 계약 후보라 사람 판정 전(빼지 않음). at: 그 줄의 은행 입금일(YYYY-MM-DD)
export type BankLink = { db: string; code?: string; page: string; part?: string; kind?: string; amount?: number | null; ambiguous?: boolean; at?: string }

// daily: 통화별 날짜 → 원화 환율(fx.ts 일별 기준환율). 없으면 모든 날짜에 오늘 환율
export type Rates = { JPY: number; USD: number; CNY: number; at: string; source: string; daily?: Partial<Record<'JPY' | 'USD' | 'CNY', Record<string, number>>> }

// year null: 전체. upto: 연간일 때 이 달까지만(올해와 견주는 전년 같은 기간). cut: 이 날(YYYY-MM-DD)까지만, 그날 포함(올해 연간과 견주는 전년 같은 날까지)
export type Period = { year: number | null; month: number | null; upto?: number | null; cut?: string }

const DONE = '송금 완료'
export const CLOSED = '종결' // 중복, 지급 아님 등 끝난 행(인혁 261106). 나가지 않을 돈이라 미지급금, 보류, 원가, 매출 몫에서 모두 뺌
// 원가 덜 붙음 판정(계약 단위, 261102 → 인혁 261112). 계약 DB 「예상 원가(원)」가 있으면 지급 합계가 그 90% 미만,
// 없으면 마진율이 문턱 이상. 체험단(T)은 원래 마진이 높아 문턱을 따로 둠
// ponytail: 유형별 고정 문턱, 예상 원가 칸이 채워지면 그쪽이 우선
export const HIGH_MARGIN = 0.7
export const HIGH_MARGIN_TRIAL = 0.85
const EXPECTED_SLACK = 0.9 // 외화 지급의 환율 차이 여유
export const marginCap = (c: Contract) => (/^\d{4}-T-/.test(c.code) ? HIGH_MARGIN_TRIAL : HIGH_MARGIN)
// missing: 고객 입금이 다 끝나고 마지막 입금분 송금 회차도 지남(빠진 지급 행 확인 대상), pending: 아직 송금 신청 전일 수 있음
export type CostFlag = 'missing' | 'pending' | null
function costFlag(c: Contract, cost: number, rate: number | null, today: string): CostFlag {
  const low = c.expectedCost != null ? cost < c.expectedCost * EXPECTED_SLACK : rate != null && rate >= marginCap(c)
  if (!low) return null
  const last = recognitions(c, today).map((x) => x.date).filter((d): d is string => !!d).sort().at(-1)
  return paidUp(c, today) && last && cyclePayday(last) < today ? 'missing' : 'pending'
}
const IN_FLIGHT = ['송금 가능', '모인 접수', '원화 이체 대기']

export function rateOf(c: Currency | null, r: Rates): number | null {
  if (c === 'KRW') return 1
  if (c === 'JPY' || c === 'USD' || c === 'CNY') return r[c]
  return null
}

/** 그날 환율. 주말, 휴일은 앞선 7일 안의 가장 가까운 날, 날짜가 없거나 일별 환율이 없으면 오늘 환율 */
export function rateOn(cur: 'JPY' | 'USD' | 'CNY', r: Rates, date?: string | null): number {
  const d = date ? r.daily?.[cur] : undefined
  if (d) for (let i = 0; i < 7; i++) {
    const v = d[new Date(Date.parse(date!) - i * 86_400_000).toISOString().slice(0, 10)]
    if (v) return v
  }
  return r[cur]
}

/** 계약 공급가 원화 환산. 원화 칸 우선, 없으면 엔화 칸 × 환율. 둘 다 없으면 null. date를 주면 그날 환율(입금일 환산) */
export function supplyKrw(c: Contract, r: Rates, date?: string | null): number | null {
  if (c.supplyKrw != null) return c.supplyKrw
  if (c.supplyJpy != null) return c.supplyJpy * rateOn('JPY', r, date)
  if (c.supplyUsd != null) return c.supplyUsd * rateOn('USD', r, date)
  return null
}

/** 입금된 몫은 입금일 환율, 입금 전 몫은 오늘 환율로 환산한 공급가 합(외화 계약의 매출, 마진용) */
export function realizedSupplyKrw(c: Contract, r: Rates, today: string): number | null {
  const recs = recognitions(c, today)
  if (supplyKrw(c, r) == null || !recs.length) return supplyKrw(c, r)
  return recs.reduce((a, x) => a + supplyKrw(c, r, x.date)! * x.share, 0)
}

/** 계약 통화: Contract DB 통화 칸, 없으면 채워진 공급가 칸(원 → KRW, 엔 → JPY, 달러 → USD) */
export function contractCurrency(c: Contract): Currency {
  return c.currency ?? (c.supplyKrw != null ? 'KRW' : c.supplyJpy != null ? 'JPY' : c.supplyUsd != null ? 'USD' : 'KRW')
}

export type ByCur = Partial<Record<Currency, number>>

/** 지급 원화 환산(공급가). 모인 원화 청구액이 있으면 그 값, 없으면 지급액 × 환율.
 * 원화 세금계산서 VAT 포함 행은 지급액에 부가세가 들어 있어 1.1로 나눔(부가세는 매입세액 공제로 돌려받아 원가 아님, Leo 261102) */
export function payoutKrw(p: Payout, r: Rates): number | null {
  if (p.krwBilled != null) return p.krwBilled
  if (vatIncluded(p)) return Math.round(p.amount! / 1.1)
  const rate = rateOf(p.currency, r)
  return p.amount != null && rate != null ? p.amount * rate : null
}

/** 줄 돈(미지급금, 부가세 포함 현금 의무, Leo 261105): 원화 세금계산서 VAT 포함은 지급액, VAT 별도는 지급액 + 부가세 10%(원 단위 반올림),
 * 나머지는 원화 환산 그대로(3.3% 원천세도 세무서로 나가는 돈이라 공제 전). 마진, 정산은 payoutKrw(공급가) */
export function grossPayoutKrw(p: Payout, r: Rates): number | null {
  if (vatIncluded(p)) return p.amount
  if (p.deduction === '세금계산서' && p.vat === '별도' && p.currency === 'KRW' && p.amount != null) return p.amount + Math.round(p.amount * 0.1)
  return payoutKrw(p, r)
}

/** 실제로 통장에서 나가는 금액(정산 설계 4절 실지급액): 원화 사업소득 3.3% 행은 공제액(지급액 × 0.033, 원 단위 반올림)을 뺌,
 * 원화 세금계산서 VAT 별도 행은 부가세(10%, 원 단위 반올림)를 더함(정산 람다 rules.net_pay와 같음), 나머지는 원화 환산 그대로.
 * 정산과 마진은 지급액(공급가)으로 셈: 부가세는 매입세액 공제로 돌려받아 비용이 아님 */
export function netPayoutKrw(p: Payout, r: Rates): number | null {
  if (p.deduction === '사업소득 3.3%' && p.currency === 'KRW' && p.amount != null) return p.amount - Math.round(p.amount * 0.033)
  if (p.deduction === '세금계산서' && p.vat === '별도' && p.currency === 'KRW' && p.amount != null) return p.amount + Math.round(p.amount * 0.1)
  if (vatIncluded(p)) return p.amount
  return payoutKrw(p, r)
}

const vatIncluded = (p: Payout) => p.deduction === '세금계산서' && p.vat === '포함' && p.currency === 'KRW' && p.amount != null

/** 금액 글에서 첫 금액(1,000 이상)을 읽음. 「판매수수료 15%」 같은 비율은 금액이 아니므로 null */
export function parseAmount(text: string): number | null {
  for (const m of text.matchAll(/\d[\d,]*(?:\.\d+)?/g)) {
    const n = Number(m[0].replace(/,/g, ''))
    if (n >= 1000) return n
  }
  return null
}

export type Recognition = { date: string | null; due: string | null; share: number; estimated: boolean; part: '선금' | '잔금' } // part: 은행 원장 links 회차 이름(정산 람다 installments와 같음)

/** 공급가를 입금 회차로 나눔. 날짜가 null 인 몫은 아직 받지 않은 돈, due 는 그 회차의 입금 예정일.
 * today 를 주면 오늘 뒤의 입금일은 아직 받지 않은 돈으로 보고 그 날을 예정일로 씀(입금일 칸에 예정일을 적는 경우, Leo 261012) */
export function recognitions(c: Contract, today?: string): Recognition[] {
  const rs = split(c)
  return today ? rs.map((x) => (x.date && x.date > today ? { ...x, date: null, due: x.date } : x)) : rs
}

/** 공급가 0원 계약(무상 진행 등): 받을 돈이 없어 수금 완료로 봄 */
const isFree = (c: Contract) => (c.supplyKrw ?? c.supplyJpy ?? c.supplyUsd) === 0

function split(c: Contract): Recognition[] {
  if (isFree(c)) return []
  if (c.method === '선금+잔금') {
    const pre = parseAmount(c.preText)
    const post = parseAmount(c.postText)
    const known = pre != null && post != null && pre + post > 0
    const preShare = known ? pre / (pre + post) : 0.5
    return [
      { date: c.preDate, due: c.preDue, share: preShare, estimated: !known, part: '선금' },
      { date: c.postDate, due: c.postDue, share: 1 - preShare, estimated: !known, part: '잔금' },
    ]
  }
  if (c.method === '선금 100%') return [{ date: c.preDate ?? c.postDate, due: c.preDue ?? c.postDue, share: 1, estimated: false, part: '선금' }]
  return [{ date: c.postDate ?? c.preDate, due: c.postDue ?? c.preDue, share: 1, estimated: false, part: '잔금' }]
}

/** 은행 원장 일부 입금 합: 「계약 page:회차:kind」 → 원. 사람 판정 필요(ambiguous), 금액 없는 항목, kind 전액이나 없음은 뺌 */
export function partialPaid(links: BankLink[]): Map<string, number> {
  const m = new Map<string, number>()
  for (const l of links) {
    if (l.ambiguous || l.amount == null || (l.kind !== '공급가' && l.kind !== '부가세')) continue
    const k = `${l.page}:${l.part ?? ''}:${l.kind}`
    m.set(k, (m.get(k) ?? 0) + l.amount)
  }
  return m
}

/** partialPaid와 같은 줄을 은행 입금일과 함께: 「계약 page:회차:kind」 → [{at, amount}]. 입금일 없는 줄은 뺌(자금 캘린더 현금 표시용) */
export type DatedPaid = Map<string, { at: string; amount: number }[]>
export function partialDated(links: BankLink[]): DatedPaid {
  const m: DatedPaid = new Map()
  for (const l of links) {
    if (l.ambiguous || l.amount == null || !l.at || (l.kind !== '공급가' && l.kind !== '부가세')) continue
    const k = `${l.page}:${l.part ?? ''}:${l.kind}`
    m.set(k, [...(m.get(k) ?? []), { at: l.at, amount: l.amount }])
  }
  return m
}

const PARTS = ['선금', '잔금', '']
const sumPaid = (paid: Map<string, number>, page: string, parts: string[], kinds: string[]) =>
  parts.reduce((a, p) => a + kinds.reduce((b, k) => b + (paid.get(`${page}:${p}:${k}`) ?? 0), 0), 0)
// 은행 원장은 2025-01-02부터라 그 전 계약은 고객사 부가세 입금을 확인할 수 없음(Leo 261105): 부가세(고객사) 줄을 만들지 않음
const VAT_LEDGER_START = '2025-01-01'

/** 수출바우처 고객사 부가세: 부가세 칸(없으면 원화 공급가 10%)과 원장 부가세 입금 합. 바우처가 아니거나 원장 시작 전 계약은 null */
export function clientVat(c: Contract, paid: Map<string, number>): { vat: number; got: number } | null {
  if (!c.voucher) return null
  const d = contractDay(c)
  if (d && d < VAT_LEDGER_START) return null
  const vat = c.vatKrw ?? (contractCurrency(c) === 'KRW' && c.supplyKrw != null ? Math.round(c.supplyKrw * 0.1) : 0)
  return { vat, got: sumPaid(paid, c.id, PARTS, ['부가세']) }
}
export type Inflow = { date: string | null; due: string | null; krw: number; label?: string; noTotal?: boolean; part?: '선금' | '잔금'; bankPaid?: number } // bankPaid: 입금 전 회차에서 이미 뺀 은행 원장 일부 입금 합

/** 계약에서 들어올(들어온) 현금, 부가세 포함(Leo 261105). 회차 금액은 합계 칸 × 몫(엔화 합계와 외화 공급가는 입금된 회차면 입금일 환율, 입금 전이면 오늘 환율), 합계가 비면 공급가(영세율, 해외).
 * 입금 전 회차는 은행 원장 일부 입금(공급가, 부가세)을 뺀 남은 금액, 입금일 있는 회차는 다 받은 것으로 봄. 한 회차 계약은 원장 회차 이름과 무관하게 뺌.
 * 수출바우처는 기관이 공급가만 내므로 회차는 공급가 × 몫(일부 입금은 공급가만 뺌). 고객사가 따로 내는 부가세 「부가세(고객사)」(clientVat)는
 * 이미 입금됐거나 정산일이 오늘 이전인 회차 몫만큼 지금 받을 돈(예정일: 지난 입금 전 회차 정산일, 없으면 마지막 입금 회차 입금일),
 * 나머지 몫은 다음 회차 정산일에 받을 돈. 원장 부가세 입금은 지금 몫에서 먼저 빼고 남으면 나머지 몫에서. 0원 이하는 뺌 */
export function inflows(c: Contract, r: Rates, today: string, paid: Map<string, number>, dated?: DatedPaid): Inflow[] {
  return c.twikr ? [] : cashIn(c, r, today, paid, dated) // 트위커 계좌로 받는 돈은 코리너스 통장에 들어오지 않음
}

/** 트위커 표시를 보지 않는 inflows. 미수 탭 「트위커 공급 계약 제외」 목록이 씀.
 * dated(자금 캘린더만 줌): 은행 원장 일부 입금을 그 은행 입금일의 들어온 돈 줄로 내고, 노션 입금일 있는 회차는 그만큼 뺀 나머지만 입금일에 둠
 * (공급가, 부가세를 다른 날 받은 회차가 부가세 들어온 날 하루에 합계 전액으로 찍히던 문제, 인혁 261113) */
function cashIn(c: Contract, r: Rates, today: string, paid: Map<string, number>, dated?: DatedPaid): Inflow[] {
  // 입금된 회차는 입금일 환율, 입금 전 회차(date null)는 오늘 환율(개요 매출과 같은 기준, 261113 감사)
  const baseOn = (d: string | null) => {
    const s = supplyKrw(c, r, d)
    const total = c.totalKrw ?? (c.totalJpy != null ? c.totalJpy * rateOn('JPY', r, d) : null)
    return c.voucher ? s : (total ?? s)
  }
  if (baseOn(null) == null) return []
  const got = (parts: string[], kinds: string[]) => sumPaid(paid, c.id, parts, kinds)
  const kinds = c.voucher ? ['공급가'] : ['공급가', '부가세']
  const recs = recognitions(c, today)
  const partsOf = (x: Recognition) => (recs.length === 1 ? PARTS : [x.part])
  // 입금일 있는 회차는 은행 입금일이 있어 따로 찍히는 일부 입금만 뺌(입금일 없는 옛 캐시 링크면 예전처럼 전액)
  const banked = (x: Recognition) => partsOf(x).reduce((a, p) => a + kinds.reduce((b, k) => b + (dated?.get(`${c.id}:${p}:${k}`) ?? []).reduce((s, y) => s + y.amount, 0), 0), 0)
  const out: Inflow[] = recs.map((x) => ({
    date: x.date,
    due: x.due,
    krw: baseOn(x.date)! * x.share - (x.date ? banked(x) : got(partsOf(x), kinds)),
    noTotal: !c.voucher && c.totalKrw == null && c.totalJpy == null,
    part: x.part,
    bankPaid: x.date ? undefined : got(partsOf(x), kinds) || undefined,
  }))
  if (dated) {
    for (const x of recs) for (const p of partsOf(x)) for (const k of kinds) for (const b of dated.get(`${c.id}:${p}:${k}`) ?? []) out.push({ date: b.at, due: null, krw: b.amount, label: `은행 일부 입금(${k})`, part: x.part })
    if (c.voucher) for (const p of PARTS) for (const b of dated.get(`${c.id}:${p}:부가세`) ?? []) out.push({ date: b.at, due: null, krw: b.amount, label: '부가세(고객사) 입금' })
  }
  const cv = clientVat(c, paid)
  if (cv && cv.got <= cv.vat) {
    const early = (xs: (string | null)[]) => xs.filter((d): d is string => !!d).sort()[0] ?? null
    const unpaid = recs.filter((x) => !x.date)
    const nowShare = recs.filter((x) => x.date || (x.due && x.due <= today)).reduce((a, x) => a + x.share, 0)
    const now = cv.vat * nowShare - cv.got
    const later = cv.vat * (1 - nowShare) + Math.min(0, now)
    const lastPaid = recs.map((x) => x.date).filter((d): d is string => !!d).sort().pop() ?? null
    out.push({ date: null, due: early(unpaid.filter((x) => x.due && x.due <= today).map((x) => x.due)) ?? lastPaid, krw: now, label: '부가세(고객사)' })
    out.push({ date: null, due: early(unpaid.filter((x) => !x.due || x.due > today).map((x) => x.due)), krw: later, label: '부가세(고객사)' })
  }
  return out.filter((x) => x.krw > 0)
}

/** 현금 기준 공급가(매출)를 날짜별로: 은행 원장 공급가 일부 입금은 은행 입금일에(회차 공급가 몫까지), 노션 입금일 회차는 그만큼 뺀 나머지를 입금일에.
 * 원화 계약만 원장을 씀(원장 금액이 원화라서), 그 밖은 노션 입금일에 몫 전부. 개요 매출과 크리에이터 매출 몫, 원가 비율이 같이 씀(인혁 261113) */
export function cashSupply(c: Contract, r: Rates, today: string, dated?: DatedPaid): { date: string; krw: number }[] {
  const recs = recognitions(c, today)
  const bank = dated && contractCurrency(c) === 'KRW'
  const out: { date: string; krw: number }[] = []
  for (const x of recs) {
    let left = x.date || bank ? supplyKrw(c, r, x.date)! * x.share : 0
    if (bank) {
      const parts = recs.length === 1 ? PARTS : [x.part]
      const bs = parts.flatMap((p) => dated!.get(`${c.id}:${p}:공급가`) ?? []).sort((a, b) => a.at.localeCompare(b.at))
      for (const b of bs) {
        const v = Math.min(b.amount, left)
        if (v > 0) out.push({ date: b.at, krw: v })
        left -= v
      }
    }
    if (x.date && left > 0) out.push({ date: x.date, krw: left })
  }
  return out
}

/** 계약 기준일: 계약일자, 없으면 시작일, 없으면 첫 입금일 */
export function contractDay(c: Contract): string | null {
  return c.contractDate ?? c.startDate ?? [c.preDate, c.postDate].filter(Boolean).sort()[0] ?? null
}

export function inPeriod(date: string | null, p: Period): boolean {
  if (p.year == null) return true
  if (!date) return false
  if (p.cut && date.slice(0, 10) > p.cut) return false
  const y = Number(date.slice(0, 4))
  const m = Number(date.slice(5, 7))
  return y === p.year && (p.month != null ? m === p.month : p.upto == null || m <= p.upto)
}

/** 견줄 기간: 월은 전월, 연간은 전년(올해면 같은 날까지, 2/29는 2/28), 전체는 없음 */
export function priorPeriod(p: Period, today: string): Period | null {
  if (p.year == null) return null
  if (p.month != null) return p.month === 1 ? { year: p.year - 1, month: 12 } : { year: p.year, month: p.month - 1 }
  const thisYear = Number(today.slice(0, 4))
  if (p.year !== thisYear) return { year: p.year - 1, month: null, upto: null }
  const md = today.slice(5, 10) === '02-29' ? '02-28' : today.slice(5, 10)
  return { year: p.year - 1, month: null, upto: Number(today.slice(5, 7)), cut: `${p.year - 1}-${md}` }
}

export type Bucket = { label: string; count: number; krw: number; alert: boolean }
export type OpenItem = { c: Contract; due: string | null; krw: number; label?: string; part?: '선금' | '잔금'; bankPaid?: number } // label: 수출바우처 「부가세(고객사)」 줄

export type ContractRow = {
  c: Contract
  day: string | null
  supply: number | null
  received: number
  cost: number
  margin: number | null
  rate: number | null
  payouts: Payout[]
  estimated: boolean
  open: boolean // 아직 받지 않은 회차가 있음
  due: string | null // 받지 않은 회차 가운데 가장 이른 입금 예정일(정산일)
  overdue: number | null // 그 예정일이 오늘보다 앞이면 지난 날수
  costFlag: CostFlag
}

export type CreatorRow = {
  name: string // 같은 수취인 지급 가운데 가장 최근 이름
  key: string // 수취인 id, 없으면 이름
  aliases: string[] // 같은 수취인의 다른 이름
  currencies: Currency[]
  revenue: number // 계약 공급가 가운데 지급 비율로 나눈 몫
  revenueCount: number
  paid: number // 상태 무관 지급 합
  paidCount: number
  linkedPaid: number // 매출 몫이 있는 지급만(마진율 짝)
  done: number
  inFlight: number
  held: number
  payouts: Payout[]
  estimated: number // 매출 몫 가운데 매출 단가 없이 지급 비율로 나눈 추정 몫(여러 명이 든 계약)
  shares: { c: Contract; share: number; paid: number; estimated: boolean; flag: CostFlag }[]
  lines: { p: Payout; c?: Contract; krw: number; share: number; cost: number; inP: boolean; why: string | null }[] // 상세 화면 표: 지급 행마다 매출 몫과 원가. inP는 정산 합계에 든 행, why는 몫이 없는 이유
  months: { month: string; revenue: number; paid: number; keys: string[] }[] // 기준(basis)에 따른 달별, keys: 안건(계약, 계약 없으면 지급 행), 기준과 무관하게 계약 기준일의 달
}

export type OwnerRow = { owner: string; count: number; supply: number; received: number; cost: number; margin: number; rate: number | null }

export type Gaps = {
  unsigned: number // 유니크코드가 없는 서명 전 계약(집계에서 뺌)
  noDeposit: number // 입금일이 하나도 없는 수입 계약
  noSupply: number
  noDay: number
  estimatedSplit: number
  unlinked: { count: number; krw: number } // 수입 계약이 없는 지급
  unlinkedOpen: { count: number; krw: number } // 그중 송금 완료가 아닌 행(송금 완료는 닫은 것으로 봄, 개요 카드)
  doneByReq: { count: number; krw: number } // 송금일 없이 송금 요청일(신청일)로 센 송금 완료(어림)
  doneNoDate: { count: number; krw: number } // 송금일, 송금 요청일이 모두 없는 송금 완료(정산에서 빠짐)
  fxNoBilled: number // 원화 청구액 없는 외화 송금 완료
  noRate: number // 통화나 금액이 없어 환산 못 한 지급
  overPriced: number // 매출 단가 합이 공급가를 넘어 단가 비율로 줄인 계약
  highMargin: { missing: number; pending: number } // 고른 기간 계약 중 원가 덜 붙음(costFlag) 건수
  dead: { count: number; krw: number } // 종결이거나 비고 맨 윗줄에 해제 금지가 적혀 마진, 매출 몫에서 뺀 지급(수입 계약 연결분, isDead)
  bankAmbiguous: number // 은행 원장에서 여러 계약 후보라 사람 판정이 필요한 연결(받을 돈에서 빼지 않음)
  bankOverpaidVat: number // 원장 부가세 입금이 계약 부가세보다 많은 수출바우처 계약(부가세 더 들어옴, 받을 돈 줄 없음)
}

// 원가 확정 계약 판정: confirmedMargin, ownerConfirmed, 크리에이터 탭 마진 총액 카드 보조 표기가 같이 씀
// 수수료형(인혁 261218): 공급가 0원(또는 없음)인데 크리에이터 지급 원가가 붙은 계약. 매출이 공급가 밖(수수료)이라 공급가 대비 마진율이 안 나옴. 구간별 마진율, 구간별 실적에서 뺌
export const isFee = (x: ContractRow) => !x.c.isExpense && !x.c.excluded && !x.supply && x.cost > 0
export const isSure = (x: ContractRow, isThin: (month: string) => boolean) => x.supply != null && x.margin != null && !x.costFlag && !x.c.voucher && !isThin((x.day ?? '').slice(0, 7))

/** 원가 확정 마진(개요 타일, 인혁 261204): 지급이 연결된 계약 가운데 원가 미확정, 누락 의심(costFlag), 수출바우처 계약과
 * 지급이 덜 붙은 달(isThin(YYYY-MM): 하이라키 지도 partial_cost 달과 진행 중인 달)의 계약을 뺌. out = 지급 연결 계약 가운데 빠진 건수, thin = 그중 빠진 달 */
export function confirmedMargin(rows: ContractRow[], isThin: (month: string) => boolean) {
  const linked = rows.filter((x) => x.supply != null && x.margin != null)
  const sure = linked.filter((x) => isSure(x, isThin))
  const supply = sure.reduce((a, x) => a + (x.supply ?? 0), 0), margin = sure.reduce((a, x) => a + (x.margin ?? 0), 0)
  const months = [...new Set(linked.map((x) => (x.day ?? '').slice(0, 7)))].filter(isThin).sort()
  return { margin, rate: supply ? margin / supply : null, supply, n: sure.length, out: linked.length - sure.length, thin: months }
}

/** 담당자별 원가 확정 마진: confirmedMargin과 같은 계약을 정담당 n분의 1로 나눔. 담당자 합 = confirmedMargin의 margin, supply */
export function ownerConfirmed(rows: ContractRow[], alias: Record<string, string>, dealOwner: Record<string, string[]>, isThin: (month: string) => boolean) {
  const out = new Map<string, { margin: number; supply: number; rate: number | null }>()
  for (const x of rows) {
    if (!isSure(x, isThin)) continue
    const keys = ownersOf(x.c, alias, dealOwner)
    for (const key of keys) {
      const o = out.get(key) ?? { margin: 0, supply: 0, rate: null }
      o.margin += x.margin! / keys.length
      o.supply += x.supply! / keys.length
      o.rate = o.supply ? o.margin / o.supply : null
      out.set(key, o)
    }
  }
  return out
}

export type Model = {
  summary: { revenue: number; revenueByCur: ByCur; receivable: number; settled: number; settledEst: number; payable: number; held: number; margin: number; marginRate: number | null; marginSupply: number; marginN: number; linkedRevenue: number }
  monthly: { month: string; revenue: number; settled: number; revenueByCur: ByCur }[] // revenueByCur: 매출을 계약 통화별로(원화 환산)
  contracts: ContractRow[]
  creators: CreatorRow[]
  owners: OwnerRow[]
  gaps: Gaps
  receivables: { buckets: Bucket[]; open: OpenItem[]; twikr: OpenItem[] } // twikr: 트위커 표시라 받을 돈에서 뺀 계약의 입금 전 회차(미수 탭 안내). 받을 돈(부가세 포함, 일부 입금 뺀 남은 금액) 만기 구간, 회차 목록(예정일 이른 순, 없는 것 뒤)
  payables: Bucket[] // 줄 돈 상태 묶음(부가세 포함, grossPayoutKrw)
  alias: Record<string, string> // owners 를 묶은 담당자 별칭 표(ownerAlias), 화면이 ownersOf 에 같은 표를 넘김
  dealOwner: Record<string, string[]> // 주간 잡 안건별 정담당 표(추이 파일 deal_owner), 화면이 ownersOf 에 같은 표를 넘김
  departed: string[] // 퇴사자 이름(구성원 DB 퇴사일이 오늘 전, 화면이 FinanceData.left 에서 골라 넘김)
}

const DAY = 86_400_000
const daysFrom = (today: string, d: string) => Math.round((Date.parse(d) - Date.parse(today)) / DAY)

/** 받을 돈 회차를 입금 예정일 기준 구간으로 */
export function agingBuckets(open: OpenItem[], today: string): Bucket[] {
  const defs: [string, (d: number | null) => boolean, boolean][] = [
    ['60일 넘게 지남', (d) => d != null && d < -60, true],
    ['31~60일 지남', (d) => d != null && d >= -60 && d < -30, true],
    ['1~30일 지남', (d) => d != null && d >= -30 && d < 0, true],
    ['30일 안에 예정', (d) => d != null && d >= 0 && d <= 30, false],
    ['그 뒤 예정', (d) => d != null && d > 30, false],
    ['예정일 없음', (d) => d == null, false],
  ]
  return defs.map(([label, hit, alert]) => {
    const xs = open.filter((o) => hit(o.due ? daysFrom(today, o.due) : null))
    return { label, alert, count: xs.length, krw: xs.reduce((a, o) => a + o.krw, 0) }
  })
}

/** 담당자 표기 → 노션 「구성원 (결재 조직도)」 전체 이름. 이름 자신, 짧은 이름(띄어 쓴 이름은 끝 토막, 붙여 쓴 이름은 첫 글자 뺀 나머지),
 * 「표기」 칸 항목. 짧은 이름이 두 사람에게 겹치면 뺌(표기 칸에 적힌 것은 넣음). 앞선 것을 뒤가 덮음: 짧은 이름 < 전체 이름 < 표기(brain name_alias 와 같은 순서) */
export function ownerAlias(members: { name: string; aka: string[] }[]): Record<string, string> {
  const short = (n: string) => (n.includes(' ') ? n.split(/\s+/).at(-1)! : n.slice(1))
  const who = new Map<string, Set<string>>()
  for (const { name } of members) if (name && short(name)) who.set(short(name), (who.get(short(name)) ?? new Set()).add(name))
  const out: Record<string, string> = {}
  for (const [s, ns] of who) if (ns.size === 1) out[s] = [...ns][0]
  for (const { name } of members) if (name) out[name] = name
  for (const { name, aka } of members) if (name) for (const a of aka) if (a.trim()) out[a.trim()] = name
  return out
}
/** 안건 정담당 목록: 주간 잡 담당 표(dealOwner, 운영보드 우선, 퇴사자 인계 반영)에 유니크코드가 있으면 그 목록.
 * 없으면 계약 담당자(정)를 「,」와 「/」로 나누고 앞뒤 공백을 지워 별칭 표(ownerAlias)로 맞춘 뒤 중복 없이, 표에 없으면 원문 그대로, 비면 미배정(주간 잡 사람 단면 행 이름과 같게)
 * ponytail: 담당 표가 매일 아침(화~일 06:50, 월 07:00) 갱신이라 그 뒤 운영보드 담당 변경은 다음 날 아침 반영, 새 계약은 계약 담당자(정)로 먼저 표시 */
export const ownersOf = (c: Contract, alias: Record<string, string>, dealOwner: Record<string, string[]> = {}): string[] => {
  const d = dealOwner[c.code]
  if (d?.length) return [...new Set(d)]
  const xs = [...new Set(c.owner.split(/[,/]/).map((s) => s.trim()).filter(Boolean).map((s) => alias[s] ?? s))]
  return xs.length ? xs : ['미배정']
}

/** 건수 표기: 정담당 n분의 1이라 소수가 생김. 정수면 정수, 아니면 소수 한 자리(더한 값의 부동소수 오차는 반올림으로 지움) */
export const cnt = (n: number) => {
  const r = Math.round(n * 10) / 10
  return Number.isInteger(r) ? String(r) : r.toFixed(1)
}

/** 지급 기준일: 송금일, 없으면 송금 요청일, 없으면 연결 계약 기준일 */
/** 크리에이터 묶기 키: 수취인(계좌)이 같으면 이름이 달라도 한 사람 */
// 이름 비교 키: 대소문자, 연속 공백(줄바꿈 없는 공백 포함), 전각 차이만 무시. 같은 수취인이 「Sunnyway Inc.」, 「SUNNYWAY INC.」로 갈리던 14쌍(261114 정산 마스터 대조)
export const nameKey = (s: string) => (s ?? '').normalize('NFKC').replace(/\s+/g, ' ').trim().toUpperCase()
export const creatorKey = (p: Payout) => p.payeeId || nameKey(p.name)
// 크리에이터 대표 이름: 같은 키 지급 가운데 가장 최근(송금일, 없으면 요청일, 같으면 지급 ID 큰 것)의 이름. 재무와 정산 마스터가 같이 씀
const recency = (p: Payout) => (p.sentDate ?? p.reqDate ?? '') + String(p.pid ?? 0).padStart(6, '0')
export const latestPayout = (ps: Payout[]) => ps.reduce((a, p) => (recency(p) > recency(a) ? p : a))
export const latestName = (ps: Payout[]) => latestPayout(ps).name

export function payoutDay(p: Payout, byId: Map<string, Contract>): string | null {
  const c = p.contractId ? byId.get(p.contractId) : undefined
  return p.sentDate ?? p.reqDate ?? (c ? contractDay(c) : null)
}

// cash: 매출은 입금된 달, 정산은 송금한 달. contract: 둘 다 계약 기준일의 달(공급가 전액, 그 계약에 연결된 지급 가운데 종결, 해제 금지 보류를 뺀 것)
export type Basis = 'cash' | 'contract'

// 나가지 않을 보류: 비고 맨 윗줄(최신 판단)에 해제 금지 표시(중복 행, 반송 종결, 지급 아님). 마진 원가와 크리에이터 매출 몫에서 뺌(Leo 261102)
// 아랫줄은 옛 기록이라 보지 않고(#983), 「확인 전」 조건부 해제 금지는 이미 나갔을 수 있는 돈이라 원가에 둠(#955)
const DEAD = /보류 해제 금지|다시 보내지 말 것|지급 아님/
// 수입 계약 연결이 필요한 지급: 계약 아님, 종결, 2025 옛 시트 소급 등록(비고 첫 줄 「YYMMDD 소급 등록」, 확실한 것만 연결하고 나머지는 일부러 비워 둠, Leo 261113)은 뺌
export const needsLink = (p: Payout) => !p.contractId && !p.notContract && p.status !== CLOSED && !/^\d{6} 소급 등록/.test(p.note ?? '')

export const isDead = (p: Payout) => {
  const top = (p.note ?? '').split('\n')[0]
  return p.status === CLOSED || (p.status === '보류' && DEAD.test(top) && !top.includes('확인 전'))
}

// 리소스 역산(인혁 261130): 계약 공급가 구간 하한(원화, 하한 포함 상한 미포함)과 안건 운영 기간(월). 저가 = 첫 구간
export const BANDS = [0, 3_000_000, 10_000_000, 30_000_000]
// 운영 기간(월), BANDS 구간별(인혁 261203): 3월 이후 계약의 운영보드 시작일(섭외 시작) ~ 종료일을 그 계약 크리에이터 수로 가중한 평균.
// 자리 회전이라 안건 수 평균이 아닌 인원 가중(소액 안건이 많아 안건 수 평균은 큰 안건 기간을 묻음). 업로드 완료 신호가 없어 보드 종료일 기준
export const ROTATE = [1.33, 1.06, 1.5, 1.95]
export type Band = { lo: number; hi: number | null; n: number; heads: number; solo: number; supply: number; cm: number }

// 묶음 단위(인혁 261211): 공급사 계약 하나가 여러 수입 계약을 덮으면 지급은 「묶음 대표 계약」 하나에만 걸림.
// 대표와 묶인 계약을 한 단위로 보고, 단위의 지급 전부를 각 계약에 붙이되 원가는 공급가 비율(share)로 나눔. 묶음 아닌 계약은 share 1
// 묶음 안 계약마다 자기 지급이 있으면(공급사 지급 행을 견적서대로 계약별로 나눈 묶음, 정산 관문은 서명본 합계로 비교) 나누지 않고 계약별로 바로 붙임
// ponytail: 일부 계약에만 지급이 있으면 공급가 비율 배분, 그 계약들의 실제 원가는 지급 행이 대표에만 걸려 알 수 없음
export type PayGroup = { ps: Payout[]; share: number; cs: Contract[] }
export function payGroups(contracts: Contract[], payBy: Map<string, Payout[]>, supplyOf: (c: Contract) => number | null) {
  const units = new Map<string, Contract[]>()
  for (const c of contracts) {
    const k = c.bundle || c.id
    units.set(k, [...(units.get(k) ?? []), c])
  }
  const of = new Map<string, PayGroup>()
  for (const cs of units.values()) {
    if (cs.length > 1 && cs.every((c) => payBy.get(c.id)?.length)) {
      for (const c of cs) of.set(c.id, { ps: payBy.get(c.id) ?? [], cs: [c], share: 1 })
      continue
    }
    const ps = cs.flatMap((c) => payBy.get(c.id) ?? [])
    const total = cs.reduce((a, c) => a + Math.max(0, supplyOf(c) ?? 0), 0)
    for (const c of cs) of.set(c.id, { ps, cs, share: cs.length === 1 ? 1 : total > 0 ? Math.max(0, supplyOf(c) ?? 0) / total : 1 / cs.length })
  }
  return of
}

/** 리소스 역산 구간 표: 계약일이 이번 달 − 10 ~ 이번 달 − 2(9개월, 지급이 덜 붙은 최근 두 달 제외)이고 살아 있는 지급이 1건 이상 붙은 매출 계약을
 *  공급가 구간으로 나눔. heads = 그 계약에 지급받은 크리에이터 수(creatorKey), cm = 공급가 − 지급 원가(payoutKrw).
 *  skip(계약 id): 구간 표에서만 빼고 skipped 로 셈(개요 탭 구간별 실적의 수수료형). 묶음 풀(payGroups)과 all 은 그대로 */
export function resourceBands(contracts: Contract[], payouts: Payout[], r: Rates, today: string, skip?: Set<string>) {
  const ym = (k: number) => new Date(Date.UTC(+today.slice(0, 4), +today.slice(5, 7) - 1 - k, 1)).toISOString().slice(0, 7)
  const from = ym(10), to = ym(2)
  const by = new Map<string, Payout[]>()
  for (const p of payouts) if (p.contractId && !isDead(p)) by.set(p.contractId, [...(by.get(p.contractId) ?? []), p])
  const group = payGroups(contracts, by, (c) => supplyKrw(c, r))
  const bands: Band[] = BANDS.map((lo, i) => ({ lo, hi: BANDS[i + 1] ?? null, n: 0, heads: 0, solo: 0, supply: 0, cm: 0 }))
  const all = { n: 0, supply: 0 } // 같은 창의 매출 계약 전체(지급 연결 조건만 뺌): 구간 표가 얼마나 담는지 비율용
  let skipped = 0
  for (const c of contracts) {
    const m = c.contractDate?.slice(0, 7)
    const g = group.get(c.id)
    const ps = g?.ps.length ? g.ps : undefined
    const s = supplyKrw(c, r)
    if (!c.code || c.isExpense || c.excluded || c.source === 'sheet' || !m || m < from || m > to || s == null || s < 0) continue
    all.n++
    all.supply += s
    if (!ps) continue
    if (skip?.has(c.id)) {
      skipped++
      continue
    }
    const b = [...bands].reverse().find((x) => s >= x.lo)!
    const h = new Set(ps.map(creatorKey)).size
    b.n++
    b.heads += h * g!.share
    b.solo += h === 1 ? g!.share : 0
    b.supply += s
    b.cm += s - g!.share * ps.reduce((a, p) => a + (payoutKrw(p, r) ?? 0), 0)
  }
  return { from, to, bands, all, skipped }
}

/** 월 최대 매출 역산: 동시 상한 cap 명이 운영 기간(rotateOf, 구간 인원 가중)마다 한 번 비니 월 cap ÷ 운영 기간 명 × 1명당 공급가. min 이상 구간만 받는 경우(저가 거절) */
// 300만 원 미만 계약 비중 목표 35%(인혁 261130 18:45 결정, brain-weekly 목표와 같은 값)를 반영한 구간별 안건 비중. 나머지는 볼트 261130 역산 문서의 제안 비중
export const TARGET_MIX = [0.35, 0.37, 0.22, 0.06]
// 공급가 구간 이름표. 구간별 손익분기, 하한, 목표 값은 이 레포에 두지 않고 brain 주간 잡 추이 파일 band_lines 에서만 읽음(공개 레포). 3천만 이상은 표본이 적어도 따로 둠(인혁 261213), 화면에서 「참고」 표시
export const MARGIN_BANDS = [
  { label: '300만 미만', lo: 0, hi: 3_000_000 },
  { label: '300만~1천만', lo: 3_000_000, hi: 10_000_000 },
  { label: '1천만~3천만', lo: 10_000_000, hi: 30_000_000 },
  { label: '3천만 이상', lo: 30_000_000, hi: null },
] as const
// 안건별 하한(인혁 261216): 300만 이상은 안건 하나의 손익분기, 하한, 목표를 계산. 식은 brain deal_lines 와 같고 상수는 추이 파일 band_lines.deal 에서만 읽음(이 레포에 상수를 두지 않음).
// share 는 하한 쪽, share_goal 은 목표 쪽 300만 미만 분담. floor_add, goal_add 는 손익분기에 더하는 몫
export type DealK = { other: number; share: number; share_goal: number; floor_add: number; goal_add: number; seat: number; sales: number; mgmt: number; w: number[]; rot: number[]; small: number[]; unit: number }
export type DealLine = { band: number; be: number | null; floor: number; goal: number; months: number | null; avg: boolean }
export const bandOf = (supply: number) => BANDS.filter((lo) => supply >= lo).length - 1
const up = (x: number) => Math.ceil(Math.round(100 * x * 1e6) / 1e6) // 1%p 올림(부동소수 꼬리 버림, brain 과 같음)
const down = (x: number) => Math.floor(Math.round(100 * x * 1e6) / 1e6) // 하한만 1%p 내림(인혁 261216 22:55, brain 과 같음)

/** 공급가 supply, 인원 people, 운영 기간 months(없으면 구간 평균) → 구간과 손익분기, 하한, 목표(정수 %). 300만 미만은 small(바닥, 가격표) 그대로 */
export function dealLine(k: DealK, supply: number, people: number, months?: number | null): DealLine {
  const band = bandOf(supply)
  if (band < 1) return { band, be: null, floor: k.small[0], goal: k.small[1], months: null, avg: false }
  const avg = !(months && months > 0)
  const m = avg ? k.rot[band] : months!
  const be = k.other + (k.seat * people * m + k.sales * k.w[band] + k.mgmt) / supply
  return { band, be: up(be), floor: down(be + k.floor_add + k.share), goal: up(be + k.goal_add + k.share_goal), months: m, avg }
}

// 마진 시뮬레이터(item 121, 어드민 전용): brain band_lines 를 같은 식으로 다시 계산. 입력 원값(사다리, 팀별 고정비, 300만 미만 분할)은 추이 파일 band_lines.inputs 에서만(공개 레포라 레포에 숫자 없음)
export type BandInputs = { seat_ok: number; mix: number[]; rot: number[]; hpd: number[]; price: number[]; w: number[]; ops_pay: number; sales_fix: number; mgmt_fix: number; other_fix: number; small: number[]; add: number[]; split: { label: string; share: number; heads: number; price: number }[] }
/** n 운영 인원, seatOk 1인 적정 석, salesX 건당 공급가 배수(건수는 사다리 그대로), mix 구간 안건 비중(합 1), *X 팀별 고정비 배수. 석 비용은 칸이 아니라 1인 운영 인건비 ÷ seatOk 로 계산(인혁 261217) */
export type SimKnobs = { n: number; seatOk: number; salesX: number; mix: number[]; salesFixX: number; mgmtFixX: number; otherFixX: number }
export const simDefaults = (I: BandInputs, n: number): SimKnobs => ({ n, seatOk: I.seat_ok, salesX: 1, mix: [...I.mix], salesFixX: 1, mgmtFixX: 1, otherFixX: 1 })

/** 구간 손익분기 = 구간에 나눈 고정비 ÷ 구간 매출(운영은 석, 영업은 건수 × 공수 가중, 경영지원은 건수, 나머지는 매출 비례). 하한, 목표 = 손익분기 + add, 하한은 1%p 내림, 목표는 올림.
 * 300만 미만은 small 고정, 모자라는 금액은 나머지 구간 매출로 나눠 얹음. 매출이 0인 구간은 null. 가중 목표, 영업이익은 brain goal_of 와 같은 반올림 */
export function bandSim(I: BandInputs, k: SimKnobs) {
  const sum = (xs: number[]) => xs.reduce((a, b) => a + b, 0)
  const pay = I.ops_pay // 1인 운영 인건비. 석 비용 = pay ÷ 적정 석: 적정 석을 바꾸면 석 비용만 바뀌고 운영 인건비 총액(pay × 인원)은 그대로
  const d = (k.seatOk * k.n) / sum(k.mix.map((m, i) => m * I.hpd[i] * I.rot[i]))
  const deals = k.mix.map((m) => d * m)
  const rev = deals.map((x, i) => x * I.price[i] * k.salesX)
  const seat = deals.map((x, i) => x * I.hpd[i] * I.rot[i])
  const work = deals.map((x, i) => x * I.w[i])
  const [S, ST, W] = [sum(rev), sum(seat), sum(work)]
  const ops = pay * k.n, sales = I.sales_fix * k.salesFixX, mgmt = I.mgmt_fix * k.mgmtFixX, other = I.other_fix * k.otherFixX
  const fixed = rev.map((r, i) => ops * seat[i] / ST + sales * work[i] / W + mgmt * deals[i] / d + other * r / S)
  const be = fixed.map((f, i) => (rev[i] ? f / rev[i] : null))
  const rest = S - rev[0]
  const share = (add: number, keep: number) => (rev[0] && rest ? (rev[0] * (be[0]! + add - keep / 100)) / rest : 0)
  const line = (add: number, keep: number, r = up) => [keep, ...[1, 2, 3].map((i) => (be[i] == null ? null : r(be[i]! + add + share(add, keep))))]
  const floor = line(I.add[0], I.small[0], down), goal = line(I.add[1], I.small[1])
  const F = sum(fixed)
  const wavg = (xs: (number | null)[]) => Math.round((10 * sum(xs.map((x, i) => (x ?? 0) * rev[i]))) / S) / 10
  const wGoal = wavg(goal)
  const op = Math.floor((S * wGoal / 100 - F) / 1e4) * 1e4
  // 손익분기 = 운영 리소스(석) 몫 + 영업·경영지원 인건비 몫 + 인건비 제외 고정비 몫(매출 비례라 모든 구간이 other ÷ S). 셋 다 올림 전 값, 매출 0 구간은 null(인혁 261217)
  const beOther = other / S
  const beOps = rev.map((r, i) => (r ? ops * seat[i] / ST / r : null)), beStaff = rev.map((r, i) => (r ? (sales * work[i] / W + mgmt * deals[i] / d) / r : null))
  const small = I.split.map((s) => {
    const p = s.price * k.salesX
    const x = (other / S * p + pay / k.seatOk * s.heads * I.rot[0] + sales / W * I.w[0] + mgmt / d) / p
    return { label: s.label, share: s.share, be: up(x), ops: pay / k.seatOk * s.heads * I.rot[0] / p, staff: (sales / W * I.w[0] + mgmt / d) / p }
  })
  return { be: be.map((b) => (b == null ? null : up(b))), beOther, beOps, beStaff, allOps: ops / S, allStaff: (sales + mgmt) / S, seat: pay / k.seatOk, floor, goal, beAll: Math.round(1000 * F / S) / 10, fixed: F, sales: S, deals: d, seats: k.seatOk * k.n, revShare: rev.map((r) => r / S), wFloor: wavg(floor), wGoal, op, opRate: Math.round(1000 * op / S) / 10, small }
}
export type SimOut = ReturnType<typeof bandSim>

/** 예상 섭외비 cost 로 낼 최소 공급가(1,000원 단위): 공급가 × (1 − lineAt(공급가)%) ≥ cost, 300만 미만은 공급가 ≥ 인원 × 1인 기준(unit)도.
 * lineAt 은 구간 선(band_lines.floor/goal, 결재선, 인혁 261216 결정 2) 또는 안건 선. 구간 안에서 공급가 × (1 − 선)은 공급가가 클수록 커져(선은 내려가기만 함)
 * 구간마다 이분 탐색하고 가장 작은 값. 어느 구간에서도 못 내면(선이 100% 이상) null */
export function minSupply(lineAt: (supply: number) => number, cost: number, people: number, unit: number): number | null {
  const ok = (s: number) => s * (1 - lineAt(s) / 100) >= cost && (s >= BANDS[1] || s >= people * unit)
  for (let i = 0; i < BANDS.length; i++) {
    const end = (BANDS[i + 1] ?? Infinity) - 1000
    let lo = BANDS[i] / 1000, hi = lo
    for (let step = 1; hi * 1000 <= end && !ok(hi * 1000) && hi < 1e9; step *= 2) hi = lo + step
    hi = Math.min(hi, Math.floor(end / 1000))
    if (hi * 1000 > end || !ok(hi * 1000)) continue
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2)
      if (ok(mid * 1000)) hi = mid
      else lo = mid + 1
    }
    return lo * 1000 // 아래 구간부터 보므로 처음 찾은 값이 가장 작음
  }
  return null
}

/** 구간 실적을 안건 비중 mix 로 다시 맞춘 값. 구간마다 건당 인원, 공급가, 공헌이익은 그대로 두고 건수만 mix × 전체 건수로 늘이거나 줄임 */
export function atMix(bands: Band[], mix: number[]): Band[] {
  const total = bands.reduce((a, b) => a + b.n, 0)
  return bands.map((b, i) => {
    const w = b.n ? ((mix[i] ?? 0) * total) / b.n : 0
    return { ...b, n: b.n * w, heads: b.heads * w, solo: b.solo * w, supply: b.supply * w, cm: b.cm * w }
  })
}

/** 구간 bands 의 인원 가중 운영 기간(월) = Σ 인원 × 구간 기간 ÷ Σ 인원. 인원이 없으면 null */
export function rotateOf(bands: Band[]) {
  const h = bands.reduce((a, b) => a + b.heads, 0)
  return h ? bands.reduce((a, b) => a + b.heads * ROTATE[BANDS.indexOf(b.lo)], 0) / h : null
}

export function reverseCap(bands: Band[], cap: number, min = 0) {
  const xs = bands.filter((b) => b.lo >= min)
  const [n, heads, supply, cm] = (['n', 'heads', 'supply', 'cm'] as const).map((k) => xs.reduce((a, b) => a + b[k], 0))
  const r = rotateOf(xs)
  if (!heads || !r) return null
  const perMonth = cap / r
  return { perHead: supply / heads, cmPerHead: cm / heads, sales: (perMonth * supply) / heads, cm: (perMonth * cm) / heads, deals: (perMonth * n) / heads, n }
}

/** 구간별 월 건수, 크리에이터(리소스), 공급가, 공헌이익: now = 실적 ÷ months, goal = atMix(bands, mix) 를 한 달 cap ÷ rotateOf(goal) 명에 맞춰 늘린 값(합이 reverseCap 의 sales, deals 와 같음) */
export function bandGaps(bands: Band[], mix: number[], cap: number, months: number) {
  const goal = atMix(bands, mix)
  const heads = goal.reduce((a, b) => a + b.heads, 0), r = rotateOf(goal)
  if (!heads || !r) return null
  const k = cap / r / heads
  const pick = (b: Band, f: number) => ({ n: b.n * f, heads: b.heads * f, supply: b.supply * f, cm: b.cm * f })
  return bands.map((b, i) => ({ now: pick(b, 1 / months), goal: pick(goal[i], k) }))
}

export function buildModel(contracts: Contract[], payouts: Payout[], r: Rates, period: Period, today = new Date().toISOString().slice(0, 10), basis: Basis = 'cash', links: BankLink[] = [], alias: Record<string, string> = {}, dealOwner: Record<string, string[]> = {}, departed: string[] = []): Model {
  // 봇 계약은 서명 전에 유니크코드 없이 행을 만들고 서명완료 때 코드를 발급한다. 코드 없는 행은 아직 계약이 아니라 뺀다
  const unsigned = contracts.filter((c) => !c.code).length
  const dayById = new Map(contracts.map((c) => [c.id, c])) // 서명 전 계약 포함: 지급 기준일(payoutDay)에만 씀(서명 전 계약에 걸린 지급이 기간을 고르면 사라지던 문제, 261113 감사)
  contracts = contracts.filter((c) => c.code)
  const revenueContracts = contracts.filter((c) => !c.isExpense && !c.excluded)
  const byId = new Map(contracts.map((c) => [c.id, c]))
  const krw = (p: Payout) => payoutKrw(p, r) ?? 0
  const gross = (p: Payout) => grossPayoutKrw(p, r) ?? 0
  const paid = partialPaid(links)
  const dated = partialDated(links)

  const payByContract = new Map<string, Payout[]>()
  for (const p of payouts) {
    if (!p.contractId) continue
    const list = payByContract.get(p.contractId) ?? []
    list.push(p)
    payByContract.set(p.contractId, list)
  }
  const group = payGroups(contracts, payByContract, (c) => (c.isExpense || c.excluded ? null : realizedSupplyKrw(c, r, today)))

  // 매출, 정산(기준에 따라 입금/송금된 달 또는 계약 기준일의 달, 공급가)과 받을 돈, 줄 돈(현재 잔액, 부가세 포함)
  const totals = { revenue: 0, settled: 0 }
  const revenueByCur: ByCur = {}
  let receivable = 0
  const open: OpenItem[] = []
  const twikr: OpenItem[] = []
  const monthly = new Map<string, { revenue: number; settled: number; revenueByCur: ByCur }>()
  const addCur = (o: ByCur, cur: Currency | undefined, v: number) => {
    if (cur) o[cur] = (o[cur] ?? 0) + v
  }
  const count = (date: string, key: 'revenue' | 'settled', v: number, cur?: Currency) => {
    if (inPeriod(date, period)) {
      totals[key] += v
      addCur(revenueByCur, cur, v)
    }
    if (period.year != null && !date.startsWith(String(period.year))) return
    const m = date.slice(0, 7)
    const row = monthly.get(m) ?? { revenue: 0, settled: 0, revenueByCur: {} }
    row[key] += v
    addCur(row.revenueByCur, cur, v)
    monthly.set(m, row)
  }
  // 매출 가운데 지급이 연결된 계약(계약 단위 마진을 셈하는 계약)의 몫. 마진 카드 「매출의 X%만 지급 연결」의 분자라 매출과 같은 기준으로 셈
  let linkedRevenue = 0
  for (const c of revenueContracts) {
    const s = supplyKrw(c, r)
    if (s == null) continue
    const cur = contractCurrency(c)
    const linked = c.source !== 'sheet' && (!!c.noPayout || (group.get(c.id)?.ps ?? []).some((p) => !isDead(p)))
    const add = (date: string, v: number) => {
      count(date, 'revenue', v, cur)
      if (linked && inPeriod(date, period)) linkedRevenue += v
    }
    if (basis === 'cash') for (const x of cashSupply(c, r, today, dated)) add(x.date, x.krw)
    for (const x of inflows(c, r, today, paid)) {
      if (x.date) continue
      receivable += x.krw
      open.push({ c, due: x.due, krw: x.krw, label: x.label, part: x.part, bankPaid: x.bankPaid }) // part: 회차 이름(선금, 잔금). 고객사 부가세 줄은 label만
    }
    if (c.twikr) for (const x of cashIn(c, r, today, paid)) if (!x.date) twikr.push({ c, due: x.due, krw: x.krw, label: x.label, part: x.part })
    const d = contractDay(c)
    if (basis === 'contract' && d) add(d, supplyKrw(c, r, d)!)
  }

  let payable = 0
  let held = 0
  let settledEst = 0 // 현금 기준 정산 중 송금일이 없어 신청월로 센 몫
  for (const p of payouts) {
    // 보류는 미지급금에서 빼고 따로 셈(Leo 261029). 마진 원가에는 들어감(Leo 261102)
    if (p.status === '보류') held += gross(p)
    else if (p.status !== DONE && p.status !== CLOSED) payable += gross(p)
    if (basis === 'cash') {
      // 원화 송금은 모인 기록이 없어 송금일이 빈 행이 있음: 은행 송금일이 들어오기 전까지 송금 요청일(신청일)의 달로 어림(Leo 261011 A안)
      const d = p.status === DONE ? (p.sentDate ?? p.reqDate) : null
      if (d) {
        count(d, 'settled', krw(p))
        if (!p.sentDate && inPeriod(d, period)) settledEst += krw(p)
      }
    } else {
      // 마진 원가와 같은 기준: 매출 제외 계약, 종결, 해제 금지 보류는 뺌(261113 감사, 종결 28행이 정산에 들어가 있었음)
      const c = p.contractId ? byId.get(p.contractId) : undefined
      const d = c && !c.isExpense && !c.excluded && !isDead(p) ? contractDay(c) : null
      if (d) count(d, 'settled', krw(p))
    }
  }
  const { revenue, settled } = totals

  // 안건별 마진: 계약 기준일이 기간 안인 수입 계약. 원가 덜 붙음 표시는 기간 밖 계약도 크리에이터 몫에 쓰므로 전부 기록
  const flagOf = new Map<string, CostFlag>()
  const rows: ContractRow[] = revenueContracts
    .map((c) => {
      const supply = realizedSupplyKrw(c, r, today)
      const recs = recognitions(c, today)
      const g = group.get(c.id)
      const ps = g?.ps ?? []
      // 보류도 원가(11/30로 밀림, 단건 송금 대기 등 결국 나갈 돈). 비고에 해제 금지가 적힌 보류(중복, 반송 종결)만 뺌(Leo 261102)
      const costPs = ps.filter((p) => !isDead(p))
      const cost = (g?.share ?? 1) * costPs.reduce((a, p) => a + krw(p), 0) // 묶음이면 단위 원가의 공급가 비율 몫
      // 개요 현금 매출과 같은 cashSupply(은행 원장 공급가 일부 입금 포함, 날짜 상한 없음)
      const received = supply == null ? 0 : cashSupply(c, r, today, dated).reduce((a, x) => a + x.krw, 0)
      // 지급이 하나도 연결되지 않은 계약(시트 계약 포함)은 비용을 몰라 마진을 셈하지 않음(공급가 전액이 마진으로 부풀려짐, Leo 261012).
      // 「크리에이터 지급 없음」 계약은 원가 0이 정상이라 마진에 넣음(인혁 261105)
      const margin = supply == null || c.source === 'sheet' || (!costPs.length && !c.noPayout) ? null : supply - cost
      const unpaid = recs.filter((x) => !x.date)
      const due = unpaid.map((x) => x.due).filter((d): d is string => !!d).sort()[0] ?? null
      const late = due ? -daysFrom(today, due) : 0
      const rate = margin != null && supply ? margin / supply : null
      const flag = supply == null || c.source === 'sheet' || c.noPayout ? null : costFlag(c, cost, rate, today)
      flagOf.set(c.id, flag)
      return {
        c,
        day: contractDay(c),
        supply,
        received,
        cost,
        margin,
        rate,
        costFlag: flag,
        payouts: ps,
        estimated: recs.some((x) => x.estimated),
        open: unpaid.length > 0,
        due,
        overdue: late > 0 ? late : null,
      }
    })
    .filter((x) => inPeriod(x.day, period))
    .sort((a, b) => (b.day ?? '').localeCompare(a.day ?? ''))

  const priced = rows.filter((x) => x.supply != null)
  const margined = priced.filter((x) => x.margin != null)
  const sumSupply = margined.reduce((a, x) => a + (x.supply ?? 0), 0)
  const sumMargin = margined.reduce((a, x) => a + (x.margin ?? 0), 0)

  // 크리에이터 매출 몫: 매출 단가가 있는 지급은 그 값(계약 통화 → 원화는 공급가 환산 비율), 남은 공급가는 단가 없는 지급끼리 지급액 비율로.
  // 지급 비율 배분은 한 계약의 참여자 전원에게 계약 마진율을 똑같이 매겨서, 여러 명이 든 계약이면 추정으로 표시(뉴믹스, Leo 261030)
  // 보류 지급도 몫을 받고 원가에 듦, 나가지 않을 보류(isDead)는 둘 다 빠짐(계약 마진과 같은 기준이라 크리에이터 마진 합 = 계약 마진). 매출 단가 합이 공급가를 넘으면 단가 비율로 줄여 공급가에 맞추고 점검에 셈
  const shareOf = new Map<string, { share: number; estimated: boolean }>()
  let overPriced = 0
  // 묶음은 단위 하나로(공급가와 액면을 묶음 계약 합으로): 대표 계약 공급가만으로 나누면 묶인 계약 몫의 지급까지 대표 공급가로 나눠 가짐
  const units = new Map<Contract[], PayGroup>() // 묶음 계약끼리 cs 배열을 같이 씀
  for (const cid of payByContract.keys()) {
    const g = byId.has(cid) ? group.get(cid) : undefined
    if (g) units.set(g.cs, g)
  }
  for (const g of units.values()) {
    const cs = g.cs.filter((c) => !c.isExpense && !c.excluded) // 매출 제외 계약은 개요 매출처럼 몫도 없음
    const sups = cs.map((c) => realizedSupplyKrw(c, r, today))
    if (!cs.length || sups.some((v) => v == null)) continue
    const supply = sups.reduce((a, v) => a! + v!, 0)!
    const ps = g.ps.filter((p) => !isDead(p))
    const face = cs.reduce((a, c) => a + (c.supplyKrw ?? c.supplyJpy ?? c.supplyUsd ?? 0), 0)
    const toKrw = face ? supply / face : 0
    const priced = ps.filter((p) => p.price != null && face)
    const rest = ps.filter((p) => !(p.price != null && face))
    const pricedSum = priced.reduce((a, p) => a + p.price! * toKrw, 0)
    const scale = pricedSum > supply ? supply / pricedSum : 1
    if (scale < 1) overPriced += 1
    const left = Math.max(0, supply - pricedSum * scale)
    const total = rest.reduce((a, p) => a + krw(p), 0)
    const estimated = priced.length > 0 || new Set(rest.map((p) => p.name)).size > 1
    for (const p of priced) shareOf.set(p.id, { share: p.price! * toKrw * scale, estimated: false })
    for (const p of rest) shareOf.set(p.id, { share: total > 0 ? (left * krw(p)) / total : 0, estimated })
  }

  // 크리에이터: 정산(지급 행)은 지급 기준일이 기간 안인 지급. 매출 몫과 그 원가(마진 짝)는 현금 기준이면 고객사 입금 회차 가운데 기간 안에 든 공급가 비율만큼(지급일과 무관, 입금 전 몫은 빠짐, 개요 매출과 같은 기준, Leo 261111), 발생 기준이면 계약 기준일이 기간 안인 계약의 몫 전부(계약일 환율, 개요 발생 매출과 같은 기준, Leo 261111)
  // 크리에이터: 수취인으로 묶고 이름은 가장 최근 지급의 이름(기간과 무관하게 전체 지급 기준)
  const latest = new Map<string, Payout>()
  for (const p of payouts) {
    const k = creatorKey(p), o = latest.get(k)
    if (!o || recency(p) > recency(o)) latest.set(k, p)
  }
  const creators = new Map<string, CreatorRow>()
  for (const p of payouts) {
    if (p.status === CLOSED) continue // 종결(중복, 지급 아님)은 나가지 않을 돈이라 정산 합계, 건수, 미지급·보류에서도 뺌(261112, 중복 행이 정산에 두 번 잡힘)
    const day = payoutDay(p, dayById)
    const inP = inPeriod(day, period)
    const c = p.contractId ? byId.get(p.contractId) : undefined
    const so = c ? shareOf.get(p.id) : undefined
    const full = c && so ? realizedSupplyKrw(c, r, today) ?? 0 : 0
    const got = basis === 'cash' && full > 0 ? cashSupply(c!, r, today, dated).filter((x) => inPeriod(x.date, period)).map((x) => ({ date: x.date, frac: x.krw / full })) : []
    const cd = c ? contractDay(c) : null
    // frac: 원가(지급)를 기간에 넣는 비율, revMul: 매출 몫에 곱하는 값(발생은 입금일 환율로 나눈 몫을 계약일 환율로 다시 맞춤)
    // 공급가 0원 계약(순수 RS 등, 입금 회차가 영영 없음)의 지급은 현금 기준이면 송금한 달에 원가로(인혁 261113 감사 #16, 청담안즈 10행 1,522만)
    const zero = !!(c && so && supplyKrw(c, r) === 0)
    const frac = basis === 'cash' ? (zero ? (inP ? 1 : 0) : got.reduce((a, x) => a + x.frac, 0)) : so && cd && inPeriod(cd, period) ? 1 : 0
    const revMul = basis === 'contract' && frac && full > 0 ? supplyKrw(c!, r, cd)! / full : frac
    if (!inP && !frac) continue
    const k = creatorKey(p)
    const row: CreatorRow = creators.get(k) ?? {
      name: latest.get(k)!.name, key: k, aliases: [], currencies: [], revenue: 0, revenueCount: 0, paid: 0, paidCount: 0, linkedPaid: 0, estimated: 0,
      done: 0, inFlight: 0, held: 0, payouts: [], shares: [], lines: [], months: [],
    }
    const v = krw(p)
    if (inP) {
      row.paid += v
      row.paidCount += 1
      row.payouts.push(p)
      if (p.status === DONE) row.done += v
      else if (IN_FLIGHT.includes(p.status)) row.inFlight += v
      else row.held += v
    }
    if (p.currency && !row.currencies.includes(p.currency)) row.currencies.push(p.currency) // 기간 밖 지급도 매출 몫이 있으면 통화를 보임
    const share = (so?.share ?? 0) * revMul
    const on = !!(c && so && frac)
    row.lines.push({ p, c, krw: v, share: on ? share : 0, cost: on ? v * frac : 0, inP, why: on || !c ? null : !so ? '제외' : basis === 'cash' && !cashSupply(c, r, today, dated).length ? '입금 전' : '기간 밖' })
    if (c && so && frac) {
      row.revenue += share
      row.linkedPaid += v * frac
      if (so.estimated) row.estimated += share
      const prev = row.shares.find((s) => s.c.id === c.id)
      if (prev) {
        prev.share += share
        prev.paid += v * frac
        prev.estimated ||= so.estimated
      } else {
        row.shares.push({ c, share, paid: v * frac, estimated: so.estimated, flag: flagOf.get(c.id) ?? null })
        row.revenueCount += 1
      }
    }
    // 월별: 발생은 매출 몫, 정산 모두 계약 기준일의 달(계약 없으면 지급 기준일). 현금은 매출 몫을 고객사 입금 회차의 달로 나누고, 정산은 송금 완료의 송금일(없으면 요청일) 달
    // 안건 수는 두 기준 모두 계약 기준일의 달(Leo 261028 「안건은 계약기준으로」), 기준 전환은 돈만 옮김
    const key = p.contractId ?? `p:${p.id}`
    const kd = (c && contractDay(c)) ?? day
    const put = (d: string | null | undefined, rev: number, paid: number) => {
      if (!d) return
      const ym = d.slice(0, 7)
      let mo = row.months.find((x) => x.month === ym)
      if (!mo) row.months.push((mo = { month: ym, revenue: 0, paid: 0, keys: [] }))
      if ((inP || frac) && d === kd && !mo.keys.includes(key)) mo.keys.push(key)
      mo.revenue += rev
      mo.paid += paid
    }
    if (basis === 'contract') put(kd, share, inP ? v : 0)
    else {
      if (inP && inPeriod(kd, period)) put(kd, 0, 0) // 계약 기준일이 기간 밖이면 차트에 그 달을 만들지 않음(고른 기간과 같은 축)
      if (inP && p.status === DONE) put(p.sentDate ?? p.reqDate, 0, v)
      if (so) for (const x of got) put(x.date, so.share * x.frac, 0)
    }
    if (p.name !== row.name && !row.aliases.includes(p.name)) row.aliases.push(p.name)
    creators.set(k, row)
  }
  for (const c of creators.values()) c.months.sort((a, b) => b.month.localeCompare(a.month))

  // 담당자별. 여러 명이 맡은 계약은 건수와 돈 모두 정담당 n분의 1씩(설계 261125 결정 2). 담당자 줄 합 = 회사 합계(건수는 계약 수)
  const owners = new Map<string, OwnerRow>()
  const marginSupply = new Map<string, number>() // 마진율 분모: 마진을 셈한 계약 공급가만
  for (const x of priced) {
    const keys = ownersOf(x.c, alias, dealOwner)
    const f = 1 / keys.length
    for (const key of keys) {
      const o = owners.get(key) ?? { owner: key, count: 0, supply: 0, received: 0, cost: 0, margin: 0, rate: null }
      o.count += f
      o.supply += (x.supply ?? 0) * f
      o.received += x.received * f
      o.cost += x.cost * f
      o.margin += (x.margin ?? 0) * f
      const ms = (marginSupply.get(key) ?? 0) + (x.margin != null ? (x.supply ?? 0) * f : 0)
      marginSupply.set(key, ms)
      o.rate = ms ? o.margin / ms : null
      owners.set(key, o)
    }
  }

  const unlinked = payouts.filter(needsLink)
  const unlinkedOpen = unlinked.filter((p) => p.status !== DONE)
  const doneByReq = payouts.filter((p) => p.status === DONE && !p.sentDate && p.reqDate)
  const doneNoDate = payouts.filter((p) => p.status === DONE && !p.sentDate && !p.reqDate)
  const deadPs = payouts.filter((p) => p.contractId && isDead(p))
  const gaps: Gaps = {
    unsigned,
    noDeposit: revenueContracts.filter((c) => !c.preDate && !c.postDate && !isFree(c)).length,
    noSupply: revenueContracts.filter((c) => supplyKrw(c, r) == null).length,
    noDay: revenueContracts.filter((c) => !contractDay(c)).length,
    estimatedSplit: revenueContracts.filter((c) => recognitions(c).some((x) => x.estimated)).length,
    unlinked: { count: unlinked.length, krw: unlinked.reduce((a, p) => a + krw(p), 0) },
    unlinkedOpen: { count: unlinkedOpen.length, krw: unlinkedOpen.reduce((a, p) => a + krw(p), 0) },
    doneByReq: { count: doneByReq.length, krw: doneByReq.reduce((a, p) => a + krw(p), 0) },
    doneNoDate: { count: doneNoDate.length, krw: doneNoDate.reduce((a, p) => a + krw(p), 0) },
    fxNoBilled: payouts.filter((p) => p.status === DONE && p.currency && p.currency !== 'KRW' && p.krwBilled == null).length,
    noRate: payouts.filter((p) => payoutKrw(p, r) == null).length,
    overPriced,
    highMargin: { missing: rows.filter((x) => x.costFlag === 'missing').length, pending: rows.filter((x) => x.costFlag === 'pending').length },
    dead: { count: deadPs.length, krw: deadPs.reduce((a, p) => a + krw(p), 0) },
    bankAmbiguous: links.filter((l) => l.ambiguous).length,
    bankOverpaidVat: revenueContracts.filter((c) => { const v = clientVat(c, paid); return !!v && v.got > v.vat }).length,
  }

  open.sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'))
  twikr.sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'))
  const groups: [string, (s: string) => boolean, boolean][] = [
    ['대기', (s) => s === '대기', false],
    ['송금 진행 중', (s) => IN_FLIGHT.includes(s), false],
    ['보류', (s) => s === '보류', true],
    ['기타 상태', (s) => s !== '대기' && s !== '보류' && !IN_FLIGHT.includes(s), false],
  ]
  const pending = payouts.filter((p) => p.status !== DONE && p.status !== CLOSED)
  const payables = groups
    .map(([label, hit, alert]) => {
      const xs = pending.filter((p) => hit(p.status))
      return { label, alert, count: xs.length, krw: xs.reduce((a, p) => a + gross(p), 0) }
    })
    .filter((b) => b.count > 0 || b.label !== '기타 상태')

  return {
    summary: { revenue, revenueByCur, receivable, settled, settledEst, payable, held, margin: sumMargin, marginRate: sumSupply ? sumMargin / sumSupply : null, marginSupply: sumSupply, marginN: margined.length, linkedRevenue },
    monthly: [...monthly.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([month, v]) => ({ month, ...v })),
    contracts: rows,
    creators: [...creators.values()].sort((a, b) => b.revenue - a.revenue || b.paid - a.paid),
    owners: [...owners.values()].sort((a, b) => b.supply - a.supply),
    gaps,
    receivables: { buckets: agingBuckets(open, today), open, twikr },
    payables,
    alias,
    dealOwner,
    departed,
  }
}

export const monthEnd = (d: string) => new Date(Date.UTC(Number(d.slice(0, 4)), Number(d.slice(5, 7)), 0)).toISOString().slice(0, 10)
/** 토요일이면 금요일, 일요일이면 금요일로. 공휴일은 안 봄 */
export const weekdayBack = (d: string) => {
  const t = Date.parse(d)
  const w = new Date(t).getUTCDay()
  return w === 6 || w === 0 ? new Date(t - (w === 6 ? 1 : 2) * DAY).toISOString().slice(0, 10) : d
}

/** d에서 평일 n일 앞(정산 람다 handler.weekdays_before와 같은 규칙). 공휴일은 안 봄 */
export const weekdaysBefore = (d: string, n: number) => {
  let t = Date.parse(d)
  while (n) {
    t -= DAY
    const w = new Date(t).getUTCDay()
    if (w !== 0 && w !== 6) n--
  }
  return new Date(t).toISOString().slice(0, 10)
}

// 정기 회차(정산 handler.py): 송금일은 그 달 마지막 평일, 묶음은 송금일 3평일 전에 만듦. 공휴일은 안 봄
export const payday = (ym: string) => weekdayBack(monthEnd(`${ym}-01`))
export const bundleDay = (ym: string) => weekdaysBefore(payday(ym), 3)
export const addMonth = (ym: string, n: number) => {
  const [y, m] = ym.split('-').map(Number)
  return new Date(Date.UTC(y, m - 1 + n, 1)).toISOString().slice(0, 7)
}
/** d에 송금 가능이 된 행의 송금일: 그 달 묶음 생성일 전이면 그 달 송금일, 아니면 다음 달 송금일 */
const cyclePayday = (d: string) => payday(d < bundleDay(d.slice(0, 7)) ? d.slice(0, 7) : addMonth(d.slice(0, 7), 1))

const paidUp = (c: Contract, today: string) => {
  const rs = recognitions(c, today)
  return rs.length > 0 && rs.every((x) => x.date)
}

/** 지급 예정일. 정산 마스터와 자금 캘린더가 같이 씀(설계 261028-설계-크리에이터-정산포털 「날짜 규칙」, Leo 261029 통일).
 * 송금 완료: 송금일. 모인 접수, 원화 이체 대기: 요청일(없으면 오늘) 달의 송금일. 송금 가능: 오늘 기준 회차 송금일. 보류: 없음
 * 대기는 정산 마스터에선 미정이고, 자금 캘린더용으로 고객사 입금이 끝났으면 오늘 기준 회차 송금일, 입금 전이면 노션 규칙(입금 다음 달 마지막 평일)대로
 * max(첫 미입금 회차 정산일, 오늘)이 든 달의 다음 달 송금일(인혁 261110)
 * 노션 「송금 예정일」(dueOn)이 있으면 송금 가능, 대기는 그 날을 그대로 씀. 모인 접수, 원화 이체 대기는 요청일 기록이 우선이고 임의 날짜(dueManual)만 따름(인혁 261110) */
export function payoutDue(p: Payout, byId: Map<string, Contract>, today: string): string | null {
  if (p.status === DONE) return p.sentDate
  // 요청일이 비면 오늘이 든 달의 송금일(정산 람다 portal.due와 같은 규칙, 261113 감사: 원화 이체 대기 6행이 어느 회차에도 안 나옴)
  if (p.status === '모인 접수' || p.status === '원화 이체 대기') return p.dueManual && p.dueOn ? p.dueOn : payday((p.reqDate ?? today).slice(0, 7))
  if (p.status !== '송금 가능' && p.status !== '대기') return null // 보류
  if (p.dueOn) return p.dueOn
  if (p.status === '송금 가능') return cyclePayday(today)
  const c = p.contractId ? byId.get(p.contractId) : undefined
  // 고객사 입금은 끝났는데 서류, 계좌로 대기인 행: 송금 가능과 같은 날(「서류·계좌 대기」, Leo 261026)
  if (c && paidUp(c, today)) return cyclePayday(today)
  const due = c ? (recognitions(c, today).find((x) => !x.date)?.due ?? null) : null
  return due ? payday(addMonth((due > today ? due : today).slice(0, 7), 1)) : null
}

// 나감 due: 송금 가능(고객사 입금 끝남), wait: 대기(고객사 입금 전, 계약 입금 예정일로 잡은 날짜)
export type CalItem = { kind: 'in' | 'out'; state: 'done' | 'flight' | 'due' | 'wait' | 'late' | 'guess' | 'unsigned' | 'docs' | 'paid' | 'plan' | 'recur' | 'expense' | 'arrears' | 'taxdue'; date: string; krw: number; title: string; sub: string; code: string | null; contractId: string | null; notionId: string | null; pay?: { id: string; pid: number | null }; manual?: boolean; creator?: string; fixed?: FixedCat; collect?: boolean; dup?: boolean } // dup: 세금 납기 행 비고의 「중복 의심」, collect: 고객사 수금 전 대기 행(수금 뒤에만 나감), notionId: 계약 노션 페이지(시트 행은 null), pay: 출금의 지급내역 노션 행, creator: 출금의 크리에이터 키(creatorKey), fixed: 은행 원장 고정비 줄(paid 원장 실제, plan 추정, recur 정기지출 항목 결제일 예정, expense 개인지출 정산)

// 이미 나갔는지 모르는 행(출금 확인 필요)과 사람이 풀어야 하는 사유(계약서, 문서, 업로드, 계좌 등)로 막힌 대기, 송금 가능 행은
// 자금 캘린더 출금 예정에서 뺌(보류처럼). 고객사 입금, 송금 예정일만 기다리는 대기는 그대로. 사유가 지워지면 다시 잡힘
// 모인 만료는 재신청을 기다리는 행이라 그대로 둠. 캘린더 출금 예정 카드가 같은 판정으로 뺀 건수, 금액을 셈
// 송금 진행 중(모인 접수, 원화 이체 대기)인데 송금 예정일(payoutDue)이 오늘 전인 행: 아직 나가지 않았거나 은행, 모인 대조가 늦은 행.
// 자금 캘린더(지남, 월 누적에서 뺌)와 정산 마스터(「송금일이 지났는데」 패널)가 같이 씀
export const flightLate = (p: Payout, due: string | null, today: string) => (p.status === '모인 접수' || p.status === '원화 이체 대기') && !!due && due < today

export const calBlocked = (p: Payout) => p.status !== DONE && (p.blocked.includes('출금 확인 필요') || ((p.status === '대기' || p.status === '송금 가능') && p.blocked.some((b) => b !== '수금 미완료' && b !== '송금 예정일 전' && b !== '모인 만료')))

/** 자금 캘린더: 그 달(YYYY-MM)의 들어온 돈, 들어올 돈(입금 예정일), 나간 돈, 나갈 돈(지급 예정일). 기간 필터와 무관하게 전체 행에서 고름.
 * 들어옴은 inflows(합계 칸, 부가세 포함, 영세율과 엔화는 공급가와 같음, 은행 원장 일부 입금은 그 은행 입금일에 따로, 회차 줄은 그만큼 뺀 남은 금액, 수출바우처는 기관 공급가와 고객사 부가세 줄).
 * 합계가 비면 공급가로 대신하고 표시. 나감은 실지급액(3.3% 공제 뒤, 세금계산서 VAT 별도는 부가세 더함). VAT 칸이 빈 세금계산서 행은 그대로 두고 표시 */
export function calendarMonth(contracts: Contract[], payouts: Payout[], r: Rates, ym: string, today: string, links: BankLink[] = []): CalItem[] {
  const signed = contracts.filter((c) => c.code)
  const byId = new Map(signed.map((c) => [c.id, c]))
  const out: CalItem[] = []
  const paid = partialPaid(links)
  const dated = partialDated(links)
  for (const c of contracts) {
    if (!c.code && !c.unsigned) continue
    if (c.isExpense || c.excluded) continue
    for (const x of inflows(c, r, today, paid, dated)) {
      const date = x.date ?? x.due
      if (!date?.startsWith(ym)) continue
      out.push({ kind: 'in', state: x.date ? 'done' : c.unsigned ? 'unsigned' : date < today ? 'late' : c.dueGuess ? 'guess' : 'due', date, krw: x.krw, title: c.brand || c.corp || c.code, sub: x.label ?? (x.noTotal ? '합계 없음(공급가)' : ''), code: c.code, contractId: c.id, notionId: c.source === 'sheet' ? null : c.id })
    }
  }
  for (const p of payouts) {
    if (calBlocked(p)) continue
    const date = payoutDue(p, byId, today)
    if (!date?.startsWith(ym)) continue
    const c = p.contractId ? byId.get(p.contractId) : undefined
    // 모인 접수, 원화 이체 대기는 송금 예정일이 지나야 지남(flightLate). 그 전까지는 진행 중
    const note = [p.dueManual && date === p.dueOn ? '송금 예정일 임의' : '', p.deduction === '세금계산서' && !p.vat ? '세금계산서(VAT 포함, 별도 미정)' : p.currency === 'KRW' && !p.deduction ? '공제 유형 빈칸' : ''].filter(Boolean).join(', ')
    out.push({ kind: 'out', state: p.status === DONE ? 'done' : flightLate(p, date, today) ? 'late' : IN_FLIGHT.includes(p.status) && p.status !== '송금 가능' ? 'flight' : p.status === '대기' && c && paidUp(c, today) ? 'docs' : date < today ? 'late' : p.status === '대기' ? (c?.dueGuess ? 'guess' : 'wait') : 'due', date, krw: netPayoutKrw(p, r) ?? 0, title: p.name, sub: note, code: c?.code ?? null, contractId: c?.id ?? null, notionId: c && c.source !== 'sheet' ? c.id : null, pay: { id: p.id, pid: p.pid }, manual: !!(p.dueManual && date === p.dueOn), creator: creatorKey(p), ...(p.status === '대기' && !(c && paidUp(c, today)) ? { collect: true } : {}) })
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || b.krw - a.krw)
}

/** 자금 캘린더 잔고: 월초 0에서 그날까지 입금 − 출금 누적(통장 잔액 아님). 예정일 지남, 정산일 임의(입금, 출금), 서명 전 계약은 넣지 않음. [i]가 i+1일 */
export function dailyBalance(items: CalItem[], ym: string): number[] {
  const net: number[] = Array(new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate()).fill(0)
  for (const x of items) if (x.date.startsWith(ym) && !['late', 'guess', 'unsigned'].includes(x.state)) net[+x.date.slice(8) - 1] += x.kind === 'in' ? x.krw : -x.krw
  let b = 0
  return net.map((n) => (b += n))
}

// 현금흐름(설계 볼트 261213-설계-현금흐름-캘린더): 은행 원장 고정비 줄, 잔액 기준점, 13주 예상
// 고정비 분류는 정산 람다 bank_krw.NOT_PAYOUT 판정(match_reason)을 그대로 읽음. 크리에이터 지급(확정)은 지급내역 DB에서 보므로 빼고,
// 우리 계좌 사이 이체와 모인 대금(지급내역 DB 행)도 뺌. 확인 필요(미판정) 줄도 뺌
export type FixedCat = 'payroll' | 'card' | 'tax' | 'loan' | 'overseas' | 'opex'
export const FIXED_LABEL: Record<FixedCat, string> = { payroll: '급여·4대보험', card: '카드 대금', tax: '세금', loan: '대출·리스', overseas: '해외 직원 송금', opex: '운영비·기타' }
export const FIXED_CATS = Object.keys(FIXED_LABEL) as FixedCat[]
/** 은행 원장 한 줄(받는 사람 이름은 싣지 않음). at: 거래 시각(YYYY-MM-DD HH:MM:SS), balance: 그 거래 뒤 잔액(은행 파일에 잔액 칸이 있을 때만) */
export type LedgerLine = { at: string; account: string; currency: string; dir: '입금' | '출금'; amount: number; cat: FixedCat | null; balance: number | null; items?: string[] } // items: 이름이 맞는 정기지출 항목(recurItems)
export function ledgerCat(dir: string, status: string | null, reason: string | null, who: string | null): FixedCat | null {
  const r = reason ?? ''
  if (dir !== '출금' || status !== '지급 아님') return null
  if (r.includes('우리 계좌 사이') || r.slice(0, 20).includes('모인')) return null
  if (r === '세금' || /국세|지방세|부가가치세|세무서/.test(who ?? '')) return 'tax'
  if (/급여|4대|사회보험|퇴직금/.test(r)) return 'payroll'
  if (r.includes('카드')) return 'card'
  if (/대출|리스/.test(r)) return 'loan'
  if (r.includes('해외송금') || r.includes('일본 직')) return 'overseas'
  return 'opex'
}
const lineKrw = (l: { currency: string; amount: number; at: string }, r: Rates, dated = true) =>
  l.currency === 'KRW' ? l.amount : l.currency === 'JPY' || l.currency === 'USD' || l.currency === 'CNY' ? l.amount * (dated ? rateOn(l.currency, r, l.at.slice(0, 10)) : rateOf(l.currency, r)!) : null // 환율 없는 통화(GBP)는 뺌
/** 원장 마지막 날(파일 기준일). 원장이 비면 null */
export const ledgerEnd = (lines: LedgerLine[]) => lines.reduce<string | null>((a, l) => (!a || l.at > a ? l.at : a), null)?.slice(0, 10) ?? null
const daysIn = (ym: string) => new Date(Date.UTC(+ym.slice(0, 4), +ym.slice(5, 7), 0)).getUTCDate()
/** 고정비 예정의 기준 달: 원장이 끝난 달의 앞 달(원장 마지막 날이 그 달 말일이면 그 달) */
export const fixedBase = (end: string) => (end === monthEnd(end) ? end.slice(0, 7) : addMonth(end.slice(0, 7), -1))
const median = (xs: number[]) => {
  const s = [...xs].sort((a, b) => a - b)
  return s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2
}
/** 대상 달 ym 분류별 추정(인혁 261213): 금액은 base까지 닫힌 석 달 월 합계의 중앙값, 날짜는 그 석 달 가운데 줄이 있는 가장 최근 달의 날(중앙값에 맞춰 비례 조정).
 * 세금은 작년 같은 달 줄 그대로. 날짜, 분류별 합 */
function planMonth(lines: LedgerLine[], r: Rates, ym: string, base: string, skip: Set<string> = new Set()): Map<string, number> {
  const out = new Map<string, number>()
  const add = (day: string, cat: FixedCat, krw: number) => {
    const k = `${ym}-${String(Math.min(+day, daysIn(ym))).padStart(2, '0')}|${cat}`
    out.set(k, (out.get(k) ?? 0) + krw)
  }
  const tax = addMonth(ym, -12)
  const months = [addMonth(base, -2), addMonth(base, -1), base]
  const by = new Map<string, { day: string; krw: number }[]>() // 분류|달 → 줄
  for (const l of lines) {
    if (!l.cat || (l.cat === 'opex' && l.items?.some((n) => skip.has(n)))) continue // 정기지출 항목 줄은 항목 예정 줄이 따로 맡음
    const krw = lineKrw(l, r, false)
    if (krw == null) continue
    if (l.cat === 'tax') { if (l.at.startsWith(tax)) add(l.at.slice(8, 10), 'tax', krw); continue }
    const m = l.at.slice(0, 7)
    if (months.includes(m)) by.set(`${l.cat}|${m}`, [...(by.get(`${l.cat}|${m}`) ?? []), { day: l.at.slice(8, 10), krw }])
  }
  for (const cat of FIXED_CATS) {
    if (cat === 'tax') continue
    const tot = months.map((m) => (by.get(`${cat}|${m}`) ?? []).reduce((a, x) => a + x.krw, 0))
    const med = median(tot)
    const i = tot.findLastIndex((t) => t > 0)
    if (!med || i < 0) continue
    for (const x of by.get(`${cat}|${months[i]}`)!) add(x.day, cat, (x.krw * med) / tot[i])
  }
  return out
}
const fixedItem = (date: string, cat: FixedCat, krw: number, state: 'paid' | 'plan' | 'recur' | 'late' | 'arrears' | 'taxdue', sub: string, title = FIXED_LABEL[cat]): CalItem => ({ kind: 'out', state, date, krw, title, sub, code: null, contractId: null, notionId: null, fixed: cat })
/** 정기지출 항목 DB(진행중, 월) 한 줄. day: 결제일(빈칸이면 null, 말일은 31) */
export type Recurring = { name: string; day: number | null; krw: number }
/** 경영지원 지급 DB 가운데 정기지출 항목에 걸린 미송금 행(송금 요청, 확인 필요, 원장 ID와 송금일 빈칸). date: 수신일, 없으면 납기일 */
export type RecurringOpen = { name: string; date: string; krw: number; title: string }
/** 결제일 글(「매월 22일(후불)」, 「매월 말일」) → 날. 못 읽으면 null */
export const payDay = (s: string) => (/말일/.test(s) ? 31 : +(s.match(/(\d{1,2})\s*일/)?.[1] ?? 0) || null)
const recurKey = (s: string) => s.normalize('NFKC').toLowerCase().replace(/\(주\)|㈜|주식회사|[\s()（）.,·]/g, '')
/** 은행 받는 사람 표기(who)가 맞는 정기지출 항목 이름들. names: 항목별 예금주, 거래처, 그 항목 지급 행에 이어진 출금의 받는 사람(은행에 잘려 찍혀서 서로 포함이면 맞음) */
export function recurItems(who: string | null, items: { name: string; names: string[] }[]): string[] {
  const w = recurKey(who ?? '')
  if (w.length < 2) return []
  return items.filter((x) => x.names.some((n) => { const k = recurKey(n); return k.length >= 2 && (k.includes(w) || w.includes(k)) })).map((x) => x.name)
}
const RECUR_PAID = 0.7 // 그 달 이름 맞는 운영비 줄 합이 예상 금액의 70% 이상이면 그 달은 낸 것으로 봄(같은 예금주 두 항목을 한 번에 낸 달도 포함)
/** 정기지출 항목 예정(인혁 261213): 닫힌 석 달 가운데 한 달이라도 은행 원장 운영비 줄로 낸 항목만 따로 예정 줄. 날은 결제일, 비면 낸 달들 출금일(달마다 가장 큰 줄) 중앙값.
 * 원장에 안 보이는 항목(카드로 내서 카드 대금에 들어감)과 대출, 리스 줄로만 잡히는 항목은 빠지고 지금처럼 분류 추정에 남음 */
function recurOn(lines: LedgerLine[], r: Rates, items: Recurring[], base: string) {
  const by = new Map<string, { krw: number; day: number; top: number }>() // 항목|달
  for (const l of lines) {
    if (l.cat !== 'opex' || !l.items?.length) continue
    const krw = lineKrw(l, r)
    if (krw == null) continue
    for (const n of l.items) {
      const k = `${n}|${l.at.slice(0, 7)}`
      const o = by.get(k) ?? { krw: 0, day: 0, top: 0 }
      by.set(k, { krw: o.krw + krw, ...(krw > o.top ? { day: +l.at.slice(8, 10), top: krw } : { day: o.day, top: o.top }) })
    }
  }
  const paid = (x: Recurring, ym: string) => (by.get(`${x.name}|${ym}`)?.krw ?? 0) >= x.krw * RECUR_PAID
  const months = [addMonth(base, -2), addMonth(base, -1), base]
  const on = items.flatMap((x) => {
    const hit = months.filter((m) => paid(x, m))
    return hit.length ? [{ ...x, day: x.day ?? Math.round(median(hit.map((m) => by.get(`${x.name}|${m}`)!.day))), blank: x.day == null }] : []
  })
  return { on, paid }
}
/** 자금 캘린더 고정비 줄(from~to). 원장 마지막 날까지는 원장 실제(paid), 그 뒤는 석 달 중앙값 추정(plan, 세금은 작년 같은 달). 날짜, 분류별로 한 줄(급여는 합계만) */
export function fixedItems(lines: LedgerLine[], r: Rates, from: string, to: string, recur: Recurring[] = []): CalItem[] {
  const end = ledgerEnd(lines)
  if (!end) return []
  const out: CalItem[] = []
  const paid = new Map<string, number>()
  for (const l of lines) {
    const d = l.at.slice(0, 10)
    if (!l.cat || d < from || d > to) continue
    const krw = lineKrw(l, r)
    if (krw != null) paid.set(`${d}|${l.cat}`, (paid.get(`${d}|${l.cat}`) ?? 0) + krw)
  }
  for (const [k, v] of paid) out.push(fixedItem(k.slice(0, 10), k.slice(11) as FixedCat, v, 'paid', '은행 원장'))
  const base = fixedBase(end)
  const { on, paid: done } = recurOn(lines, r, recur, base)
  const skip = new Set(on.map((x) => x.name))
  for (let ym = from.slice(0, 7); ym <= to.slice(0, 7); ym = addMonth(ym, 1)) {
    // 정기지출 항목: 그 달 원장에 이미 냈으면 건너뜀. 원장 끝 달에 결제일이 지났는데 안 냈으면 예정일 지남(13주 선에선 오늘 나감). 그 앞 달은 원장 실제만
    for (const x of ym < end.slice(0, 7) ? [] : on) {
      if (done(x, ym)) continue
      const d = `${ym}-${String(Math.min(x.day, daysIn(ym))).padStart(2, '0')}`
      if ((d >= from || d <= end) && d <= to) out.push(fixedItem(d, 'opex', x.krw, d > end ? 'recur' : 'late', x.blank ? '정기지출 항목 예상 금액, 결제일 빈칸이라 석 달 출금일 중앙값' : '정기지출 항목 결제일, 예상 금액', x.name))
    }
    for (const [k, v] of planMonth(lines, r, ym, base, skip)) {
      const d = k.slice(0, 10)
      const cat = k.slice(11) as FixedCat
      if (d > end && d >= from && d <= to) out.push(fixedItem(d, cat, v, 'plan', cat === 'tax' ? `작년 ${+ym.slice(5)}월 원장 기준 추정` : `${+addMonth(base, -2).slice(5)}~${+base.slice(5)}월 원장 중앙값 기준 추정`))
    }
  }
  return out.sort((a, b) => a.date.localeCompare(b.date) || b.krw - a.krw)
}
/** 개인지출 정산(인혁 261213): M월에 승인된 개인지출은 M+1월 10일 급여일(주말이면 앞 금요일)에 급여와 함께 나감(부대표님 261203 결정과 같은 규칙).
 * 이미 지난 급여일 몫은 나간 것으로 보고 from~to 안 급여일마다 합계 한 줄(이름 없음). at: 승인 시각(마지막 서명), krw: 원화 금액 */
export type Expense = { at: string; krw: number }
export const expensePayday = (at: string) => weekdayBack(`${addMonth(at.slice(0, 7), 1)}-10`)
export function expenseItems(xs: Expense[], from: string, to: string): CalItem[] {
  const by = new Map<string, { n: number; krw: number }>()
  for (const x of xs) {
    const d = expensePayday(x.at)
    if (d < from || d > to) continue
    const o = by.get(d) ?? { n: 0, krw: 0 }
    by.set(d, { n: o.n + 1, krw: o.krw + x.krw })
  }
  return [...by].map(([date, v]) => ({ kind: 'out', state: 'expense', date, krw: v.krw, title: '개인지출 정산(급여일에 함께)', sub: `승인 ${v.n}건, 승인 달 다음 달 10일`, code: null, contractId: null, notionId: null, fixed: 'payroll' }))
}
/** 정기지출 항목 미송금 행(지급 DB) → 출금 예정일 지남(13주 선에선 다른 지난 지급처럼 오늘 나감) */
export const recurOpenItems = (xs: RecurringOpen[]): CalItem[] => xs.map((x) => fixedItem(x.date, 'opex', x.krw, 'late', `경영지원 지급 DB 미송금: ${x.title}`, `${x.name} 미송금`))
/** 경영지원 지급 DB 체납 행(코리너스글로벌, 내용에 「체납」)과 납기일 있는 행(체납 아님), 둘 다 송금 요청이나 확인 필요, 원장 ID와 송금일 빈칸. payee: 거래처(기관), note: 비고, due: 납기일(체납 행은 null) */
export type Arrears = { payee: string; title: string; krw: number; note: string; due?: string | null }
/** 경영지원 지급 DB 행의 필요한 칸(source.ts가 노션 행에서 뽑음) */
export type GaRow = { status: string; corp: string; title: string; ledgerId: string; sent: string | null; due: string | null; krw: number | null; payee: string; note: string }
/** 체납, 세금 납기 후보: 코리너스글로벌, 상태 송금 요청이나 확인 필요(해당 없음, 보류, 송금 완료 등은 뺌), 원장 ID와 송금일 빈칸, 금액 있음. 내용에 「체납」이면 납기일 무시, 아니면 납기일 있어야 함 */
export const arrearsRows = (rs: GaRow[]): Arrears[] => rs.flatMap((r) => {
  const arr = r.title.includes('체납')
  const due = arr ? null : r.due
  return (arr || due) && r.corp === '코리너스글로벌' && ['송금 요청', '확인 필요'].includes(r.status) && !r.ledgerId && !r.sent && (r.krw ?? 0) > 0
    ? [{ payee: r.payee, title: r.title, krw: r.krw!, note: r.note, due }] : []
})
/** 체납(인혁 261214): 납부일이 정해지지 않아 오늘 나가는 것으로(13주 선, 고정비 표 이번 달). 4대보험은 급여·4대보험, 세금은 세금, 그 밖(수도 등)은 뺌.
 * 비고의 「일부 납부: … N원」은 이미 낸 몫이라 뺌(카드로 낸 몫은 카드 대금에 들어감).
 * 세금 납기(인혁 261216): 체납 아닌 세금 행은 납기일에 나감(taxdue), 납기가 지났으면 체납처럼 오늘. 세금 아닌 납기 행(과태료 등)은 뺌. 비고에 「중복 의심」이면 dup */
export function arrearsItems(xs: Arrears[], today: string): CalItem[] {
  return xs.flatMap((x) => {
    const t = `${x.payee} ${x.title}`
    const cat: FixedCat | null = /보험/.test(t) ? 'payroll' : /세무서|국세|지방세|소득세|부가가치세|주민세|면허세|법인세/.test(t) ? 'tax' : null
    if (x.due) {
      if (cat !== 'tax' || x.krw <= 0) return []
      const md = `${+x.due.slice(5, 7)}/${+x.due.slice(8, 10)}`
      return [{ ...fixedItem(x.due >= today ? x.due : today, 'tax', x.krw, x.due >= today ? 'taxdue' : 'arrears', `경영지원 지급 DB 납기 ${md}${x.due < today ? ' 지남' : ''}${x.note.includes('중복 의심') ? ', 중복 의심(비고)' : ''}`, x.title), dup: x.note.includes('중복 의심') }]
    }
    const part = [...x.note.matchAll(/일부 납부[^\n]*?([\d,]+)원/g)].reduce((a, m) => a + +m[1].replace(/,/g, ''), 0)
    const krw = x.krw - part
    return cat && krw > 0 ? [fixedItem(today, cat, krw, 'arrears', `경영지원 지급 DB 체납 ${x.krw.toLocaleString('ko-KR')}원${part ? `, 일부 납부 ${part.toLocaleString('ko-KR')}원 뺌` : ''}`, `${x.payee} 체납`)] : []
  })
}
/** 고정비 표 줄(인혁 261213 「인건비 포함하되 분기쳐서」): 인건비는 합계만(급여 한 줄, 이름 없음) */
export type FixedKey = FixedCat | 'recur' | 'expense'
export const FIXED_ROWS: { key: FixedKey; label: string; people: boolean }[] = [
  { key: 'payroll', label: FIXED_LABEL.payroll, people: true }, { key: 'overseas', label: FIXED_LABEL.overseas, people: true }, { key: 'expense', label: '개인지출 정산(급여일에 함께)', people: true },
  { key: 'recur', label: '임대료, 정기지출 항목', people: false }, { key: 'card', label: FIXED_LABEL.card, people: false }, { key: 'tax', label: FIXED_LABEL.tax, people: false },
  { key: 'loan', label: FIXED_LABEL.loan, people: false }, { key: 'opex', label: '기타 운영비', people: false },
]
/** 달별 고정비(months 순서). actual: 은행 원장 실제(정기지출 항목 줄은 recur로), plan: 원장 끝 뒤 자금 캘린더와 같은 예정(fixedItems 추정과 정기지출, 개인지출 정산).
 * 지난 개인지출 정산은 급여 줄에 섞여 나가 따로 못 가름 */
export function fixedTable(lines: LedgerLine[], r: Rates, recur: Recurring[], expenses: Expense[], months: string[], arrears: CalItem[] = []): Map<FixedKey, { actual: number; plan: number }[]> {
  const out = new Map(FIXED_ROWS.map((x) => [x.key, months.map(() => ({ actual: 0, plan: 0 }))]))
  const end = ledgerEnd(lines)
  if (!end || !months.length) return out
  const on = new Set(recurOn(lines, r, recur, fixedBase(end)).on.map((x) => x.name))
  const at = (d: string) => months.indexOf(d.slice(0, 7))
  for (const l of lines) {
    const i = at(l.at)
    const krw = l.cat && i >= 0 ? lineKrw(l, r) : null
    if (krw != null) out.get(l.cat === 'opex' && l.items?.some((n) => on.has(n)) ? 'recur' : l.cat!)![i].actual += krw
  }
  const to = monthEnd(`${months.at(-1)}-01`)
  for (const x of fixedItems(lines, r, `${months[0]}-01`, to, recur)) {
    const i = at(x.date)
    if (x.state !== 'paid' && i >= 0) out.get(x.state === 'plan' ? x.fixed! : 'recur')![i].plan += x.krw // recur, late(이번 달 결제일 지난 정기지출)
  }
  for (const x of expenseItems(expenses, new Date(Date.parse(end) + DAY).toISOString().slice(0, 10), to)) {
    const i = at(x.date)
    if (i >= 0) out.get('expense')![i].plan += x.krw
  }
  for (const x of arrears) { const i = at(x.date); if (i >= 0) out.get(x.fixed!)![i].plan += x.krw } // 체납: 오늘 달 예정
  return out
}
/** 지난달 맞춰 보기: month 실제(원장)와 그 앞 석 달 중앙값으로 만든 month 예정(세금은 작년 같은 달), 분류별. 정기지출 항목은 예상 금액을 운영비 예정에 더함 */
export function fixedCheck(lines: LedgerLine[], r: Rates, month: string, recur: Recurring[] = []): { cat: FixedCat; actual: number; plan: number }[] {
  const { on } = recurOn(lines, r, recur, addMonth(month, -1))
  const plan = planMonth(lines, r, month, addMonth(month, -1), new Set(on.map((x) => x.name)))
  for (const x of on) plan.set(`${month}-01|opex`, (plan.get(`${month}-01|opex`) ?? 0) + x.krw)
  return FIXED_CATS.map((cat) => ({
    cat,
    actual: lines.filter((l) => l.cat === cat && l.at.startsWith(month)).reduce((a, l) => a + (lineKrw(l, r) ?? 0), 0),
    plan: [...plan].filter(([k]) => k.endsWith(`|${cat}`)).reduce((a, [, v]) => a + v, 0),
  }))
}

/** 잔액 기준점: 계좌마다 잔액이 찍힌 마지막 줄 + 그 뒤 원장 입출금 = 원장 마지막 날 잔액. 신한 원화 잔액이 없으면 null(기준점 없음).
 * 잔액이 없는 다른 계좌는 0으로 두고 missing에 이름 */
export type Anchor = { krw: number; at: string; accounts: { account: string; at: string; krw: number }[]; missing: string[] }
export const MAIN_ACCOUNT = '신한 원화'
export function cashAnchor(lines: LedgerLine[], r: Rates): Anchor | null {
  const end = ledgerEnd(lines)
  const accts = [...new Set(lines.map((l) => l.account))]
  const accounts: Anchor['accounts'] = []
  for (const a of accts) {
    const ls = lines.filter((l) => l.account === a).sort((x, y) => x.at.localeCompare(y.at))
    const i = ls.findLastIndex((l) => l.balance != null)
    if (i < 0) continue
    const bal = ls.slice(i + 1).reduce((b, l) => b + (l.dir === '입금' ? l.amount : -l.amount), ls[i].balance!)
    const krw = lineKrw({ currency: ls[i].currency, amount: bal, at: end ?? ls[i].at }, r, false)
    if (krw != null) accounts.push({ account: a, at: ls[i].at.slice(0, 10), krw })
  }
  if (!end || !accounts.some((x) => x.account === MAIN_ACCOUNT)) return null
  return { krw: accounts.reduce((s, x) => s + x.krw, 0), at: end, accounts, missing: accts.filter((a) => !accounts.some((x) => x.account === a)) }
}

/** 13주(days일) 예상. 기준점이 있으면 원장 마지막 날 잔액에서 그 뒤 흐름을 더하고, 없으면 오늘을 0으로 둔 순증감.
 * plan: 들어올 돈(입금 예정, 이미 들어온 것) + 나갈 돈, floor: 입금 0(이미 들어온 것만, 대표님 「바닥」 261104).
 * 지난 입금 예정(late)과 정산일 임의, 서명 전 입금은 넣지 않음(late는 lateIn 합계, 미수 탭). 지난 출금 예정(late)은 오늘 나가는 것으로 */
export type OutlookDay = { date: string; plan: number; floor: number; in: number; out: Record<'creator' | FixedCat, number> }
export type Outlook = { anchor: Anchor | null; start: number; days: OutlookDay[]; lateIn: { n: number; krw: number }; lateOut: { n: number; krw: number }; arrears: { n: number; krw: number }; collect: { n: number; krw: number }; skipped: { n: number; krw: number }; low: { date: string; krw: number }; below: string | null }
export function cashOutlook(items: CalItem[], anchor: Anchor | null, today: string, n = 91, line: number | null = null): Outlook {
  const after = anchor ? anchor.at : new Date(Date.parse(today) - DAY).toISOString().slice(0, 10) // 이 날 뒤 흐름만
  const last = new Date(Date.parse(today) + (n - 1) * DAY).toISOString().slice(0, 10)
  const zero = () => ({ creator: 0, ...Object.fromEntries(FIXED_CATS.map((c) => [c, 0])) }) as OutlookDay['out']
  const days: OutlookDay[] = Array.from({ length: n }, (_, i) => ({ date: new Date(Date.parse(today) + i * DAY).toISOString().slice(0, 10), plan: 0, floor: 0, in: 0, out: zero() }))
  let start = anchor?.krw ?? 0
  let startFloor = start
  const lateIn = { n: 0, krw: 0 }, lateOut = { n: 0, krw: 0 }, arrears = { n: 0, krw: 0 }, collect = { n: 0, krw: 0 }, skipped = { n: 0, krw: 0 }
  for (const x of items) {
    if (x.kind === 'in') {
      if (x.state === 'late') { lateIn.n++; lateIn.krw += x.krw; continue }
      if (x.state !== 'done' && x.state !== 'due') { if (x.date > after && x.date <= last) { skipped.n++; skipped.krw += x.krw }; continue }
    }
    // 예정일이 지났는데 고객사 수금 전인 대기 지급은 수금 뒤에만 나가므로 선에 넣지 않고 따로 셈(송금 규칙: 수금 미완료는 보류)
    if (x.kind === 'out' && x.state === 'late' && x.collect) { collect.n++; collect.krw += x.krw; continue }
    const date = x.kind === 'out' && (x.state === 'late' || x.state === 'arrears') ? today : x.date
    if (x.kind === 'out' && x.state === 'late') { lateOut.n++; lateOut.krw += x.krw }
    else if (x.state === 'arrears') { arrears.n++; arrears.krw += x.krw }
    else if (date <= after && x.state !== 'taxdue') continue // 세금 납기 행은 미송금이 확실해 기준점 날짜와 같아도 넣음
    if (date > last) continue
    const v = x.kind === 'in' ? x.krw : -x.krw
    const both = x.kind === 'out' || x.state === 'done'
    if (date < today) { start += v; if (both) startFloor += v; continue }
    const d = days[Math.round((Date.parse(date) - Date.parse(today)) / DAY)]
    d.plan += v
    if (both) d.floor += v
    if (x.kind === 'in') d.in += x.krw
    else d.out[x.fixed ?? 'creator'] += x.krw
  }
  let p = start, f = startFloor
  for (const d of days) { d.plan = p += d.plan; d.floor = f += d.floor }
  const low = days.reduce((a, d) => (d.plan < a.plan ? d : a), days[0])
  const below = anchor && line != null ? (days.find((d) => d.plan < line)?.date ?? null) : null
  return { anchor, start, days, lateIn, lateOut, arrears, collect, skipped, low: { date: low.date, krw: low.plan }, below }
}

// 담당자 탭 분기 한 장(설계 261125 「3. 개인 성과」, 「순서 3 설계」). 사람 단면(people)은 주간 잡이 계산해 추이 파일에 싣고 여기선 석 달을 더하기만 함
const QSUM = ['deals', 'supply', 'contrib', 'rep_n', 'rep_amt', 'twikr_est'] as const
type QSum = Record<(typeof QSUM)[number], number>
export const quarterOf = (ym: string) => `${ym.slice(0, 4)}-Q${Math.ceil(Number(ym.slice(5, 7)) / 3)}`
export const quarterLabel = (q: string) => `${q.slice(0, 4)} ${q.slice(6)}분기`
const monthsOfQ = (q: string) => [1, 2, 3].map((i) => `${q.slice(0, 4)}-${String((Number(q.slice(6)) - 1) * 3 + i).padStart(2, '0')}`)
const prevQ = (q: string) => (q.endsWith('Q1') ? `${Number(q.slice(0, 4)) - 1}-Q4` : `${q.slice(0, 6)}${Number(q.slice(6)) - 1}`)
const inData = (p: People, q: string) => monthsOfQ(q).filter((m) => p.months.includes(m))
/** people.months 에서 나오는 분기(오름차순) */
export const quarters = (p: People) => [...new Set(p.months.map(quarterOf))].sort()
/** 기본 분기: 석 달이 모두 사람 단면에 있는 가장 최근 분기, 없으면 가장 최근 분기 */
export const defaultQuarter = (p: People) => quarters(p).filter((q) => inData(p, q).length === 3).at(-1) ?? quarters(p).at(-1)!
/** 버튼, 제목용 분기 이름. 석 달이 안 찬 분기는 들어 있는 달을 붙임: 2026 4분기(10월까지), 앞이 빠졌으면 2026 2분기(6월) */
export function quarterTitle(p: People, q: string) {
  const ms = inData(p, q)
  if (ms.length === 3) return quarterLabel(q)
  const mon = (m: string) => `${Number(m.slice(5))}월`
  return `${quarterLabel(q)}(${ms[0] === monthsOfQ(q)[0] ? `${mon(ms.at(-1)!)}까지` : ms.map(mon).join(', ')})`
}

/** 표 한 줄: 금액은 사람 몫(계약 값 × share)의 석 달 합. 몫은 그 코드가 한 달에만 나오면 그 share, 여러 달이면 null(달별 share 를 더하면 뜻이 없음) */
export type QuarterLine = { code: string; corp: string; share: number | null; supply: number; contrib: number; twikr: boolean }
export type QuarterRep = { code: string; corp: string; share: number | null; amt: number }
export type QuarterSheet = {
  q: string
  months: string[] // 이 분기 가운데 사람 단면에 있는 달(진행 중 분기는 석 달이 안 됨)
  full: boolean // 석 달이 모두 있음
  cur: QSum
  prev: QSum | null // 이 분기와 전 분기가 모두 석 달이 찼을 때만(덜 찬 분기끼리는 비교하지 않음)
  prevQ: string
  prevMonths: string[]
  roles: string[]
  share: { deals: number | null; supply: number | null; contrib: number | null } | null // 같은 기능(roles가 하나라도 겹치는) 사람들 합 대비, 기능이 없으면 null
  deals: QuarterLine[] // 석 달 안건(deal_list), 같은 코드는 금액만 합침, 공급가 큰 순. 금액 합 = cur.supply, cur.contrib
  rep: QuarterRep[] | null // 재계약 안건(rep_list, 계약 기준일 달). 옛 파일처럼 rep_list 가 없으면 null(이름 없이 건수, 금액만)
  proc: Record<'exc' | 'late_creator' | 'blocked' | 'margin', { n: number; items: PersonItem[] }> // 달력상 석 달에 month 가 드는 항목만, n 은 share 합
  open: Record<'backlog' | 'open', { n: number; items: PersonItem[] }> // 지금 상태(분기 무관), n 은 share 합
  actions: (NonNullable<FunnelTrend['actions']>[string][number] & { month: string })[] // 이 분기와 전 분기 「하이라키 액션」 가운데 담당이 이 사람인 줄
}

/** 사람 한 명의 분기 한 장. 값은 그 분기 달 합(없는 달은 0) */
export function quarterSheet(p: People, name: string, q: string, actions: FunnelTrend['actions'] = {}, alias: Record<string, string> = {}): QuarterSheet | null {
  const row = p.rows.find((r) => r.name === name)
  if (!row) return null
  const sum = (rows: People['rows'], ms: string[]) => {
    const t = Object.fromEntries(QSUM.map((k) => [k, 0])) as QSum
    for (const r of rows) for (const m of ms) for (const k of QSUM) t[k] += r.m?.[m]?.[k] ?? 0
    return t
  }
  const ms = inData(p, q)
  const cal = monthsOfQ(q)
  const pq = prevQ(q)
  const pms = inData(p, pq)
  const cur = sum([row], ms)
  const roles = row.roles ?? []
  const peers = p.rows.filter((r) => (r.roles ?? []).some((x) => roles.includes(x)))
  const pt = roles.length ? sum(peers, ms) : null
  const ratio = (a: number, b: number) => (b ? a / b : null)
  const deals = new Map<string, QuarterLine>()
  for (const m of ms) for (const d of row.m?.[m]?.deal_list ?? []) {
    const o = deals.get(d.code)
    if (o) Object.assign(o, { share: null, supply: o.supply + d.supply * d.share, contrib: o.contrib + d.contrib * d.share, twikr: o.twikr || d.twikr })
    else deals.set(d.code, { code: d.code, corp: d.corp, share: d.share, supply: d.supply * d.share, contrib: d.contrib * d.share, twikr: d.twikr })
  }
  const hasRep = ms.some((m) => Array.isArray(row.m?.[m]?.rep_list))
  const rep = new Map<string, QuarterRep>()
  for (const m of ms) for (const d of row.m?.[m]?.rep_list ?? []) {
    const o = rep.get(d.code)
    if (o) Object.assign(o, { share: null, amt: o.amt + d.amt * d.share })
    else rep.set(d.code, { code: d.code, corp: d.corp, share: d.share, amt: d.amt * d.share })
  }
  const n = (items: PersonItem[]) => ({ n: items.reduce((a, x) => a + (x.share ?? 1), 0), items })
  const proc = (xs: PersonItem[] = []) => n(xs.filter((x) => !!x.month && cal.includes(x.month)))
  const mine = (who: string) => who.split(/[,/]/).map((s) => s.trim()).map((s) => alias[s] ?? s).includes(name)
  return {
    q,
    months: ms,
    full: ms.length === 3,
    cur,
    prev: ms.length === 3 && pms.length === 3 ? sum([row], pms) : null,
    prevQ: pq,
    prevMonths: pms,
    roles,
    share: pt && { deals: ratio(cur.deals, pt.deals), supply: ratio(cur.supply, pt.supply), contrib: ratio(cur.contrib, pt.contrib) },
    deals: [...deals.values()].sort((a, b) => b.supply - a.supply),
    rep: hasRep ? [...rep.values()].sort((a, b) => b.amt - a.amt) : null,
    proc: { exc: proc(row.proc?.exc), late_creator: proc(row.proc?.late_creator), blocked: proc(row.proc?.blocked), margin: proc(row.proc?.margin) },
    open: { backlog: n(row.open?.backlog ?? []), open: n(row.open?.open ?? []) },
    actions: [...monthsOfQ(pq), ...cal].flatMap((m) => (actions?.[m] ?? []).filter((a) => a.who && mine(a.who)).map((a) => ({ ...a, month: m }))),
  }
}

// 운영 캐파 지금·앞으로 주 칸 안건(인혁 261219 「미래도 그렇게 되어야할듯 과거 뿐만아니라. 클릭해서 보이는거」): brain ahead.at 과 같은 규칙으로 deal_list 를 거름.
// day 가 없으면 지금 칸(진행 중 + 곧 시작 전부 = load.heads + soon_heads). 있으면 그날 칸: 진행 중은 종료일이 없거나 기준일(ref) 전(정리 필요, 모든 칸)이거나 그날 이후,
// 곧 시작은 시작일(brain 이 지난 시작일을 기준일로 덮음) ≤ 그날 ≤ 종료일, 빈 날은 열림. 항목 [유니크코드, 안건명, 석, 섭외 단계(곧 시작인데 시작일 ≤ 기준일)], 석 큰 순. 석 합 = 칸 값
export function weekDeals(dl: LoadDeal[], ref: string, day?: string): [string, string, number, boolean][] {
  const on = (x: LoadDeal) => !day || (x.soon ? (!x.start || x.start <= day) && (!x.end || x.end >= day) : !x.end || x.end < ref || x.end >= day)
  return dl.filter(on).map((x): [string, string, number, boolean] => [x.code, x.name, x.heads * x.share, x.soon && !!x.start && x.start <= ref]).sort((a, b) => b[2] - a[2])
}

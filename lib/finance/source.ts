// 노션 Contract DB, 지급내역 DB 전체 조회와 정리. next 에 기대지 않아 점검 스크립트도 그대로 쓴다.
import { Client } from '@notionhq/client'
import { ledgerCat, recurItems, payDay, type Expense, type LedgerLine, type Recurring, type RecurringOpen, type Arrears, nameKey, ownerAlias, type BankLink, type Contract, type Currency, type Payout } from './model'
import { createAdminClient } from '../supabase/admin'

type Prop = { type: string; [k: string]: unknown }
type Page = { id: string; properties: Record<string, Prop> }

const CURRENCIES = ['KRW', 'JPY', 'USD', 'CNY']
const MEMBER_DS = '73cb2d1b-4a7c-4e36-ba1d-bb5383d0f5b7' // 노션 「구성원 (결재 조직도)」, app/admin/attendance/page.tsx 와 같은 DB
const RECUR_DS = '41b01ca3-e480-8185-bece-000b24a4f7ea' // 노션 「정기지출 항목 DB」(BizOps 운영)
const GA_PAY_DS = '41b01ca3-e480-8186-88ee-000b1517a8e0' // 노션 「경영지원 지급 DB」(정산 람다 ga_pay가 채움)

/** 노션 속성 하나를 글, 숫자, 날짜, id 목록 같은 평범한 값으로 */
function val(page: Page, name: string): unknown {
  const p = page.properties[name]
  if (!p) return null
  const v = p[p.type] as any
  switch (p.type) {
    case 'title':
    case 'rich_text':
      return (v as { plain_text: string }[]).map((t) => t.plain_text).join('').trim()
    case 'select':
      return v?.name ?? null
    case 'multi_select':
      return (v as { name: string }[]).map((o) => o.name)
    case 'date':
      return v?.start ?? null
    case 'relation':
      return (v as { id: string }[]).map((o) => o.id)
    case 'formula':
      return v?.[v.type] ?? null
    case 'unique_id':
      return v?.number ?? null
    default:
      return v ?? null
  }
}

const str = (page: Page, name: string) => (val(page, name) as string | null) ?? ''
const num = (page: Page, name: string) => (val(page, name) as number | null) ?? null
const day = (page: Page, name: string) => {
  const d = val(page, name) as string | null
  return d ? d.slice(0, 10) : null
}
const first = (page: Page, name: string) => ((val(page, name) as string[] | null) ?? [])[0] ?? null

async function queryAll(notion: Client, dataSourceId: string): Promise<Page[]> {
  const out: Page[] = []
  let cursor: string | undefined
  do {
    const res = await notion.dataSources.query({ data_source_id: dataSourceId, start_cursor: cursor, page_size: 100 })
    out.push(...(res.results as unknown as Page[]))
    cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined
  } while (cursor)
  return out
}

export function toContract(page: Page): Contract {
  // 봇 광고주 계약은 서명 전 제목이 「(서명 전) 법인명」이고 서명완료 때 코드가 들어온다(정산 람다 refresh.UNSIGNED)
  const title = str(page, '유니크코드')
  const code = title.startsWith('(서명 전) ') ? '' : title
  const kind = val(page, '구분')
  return {
    id: page.id,
    code,
    brand: str(page, '브랜드명'),
    corp: str(page, '법인명'),
    owner: str(page, '담당자(정)'),
    // 구분 수식(제목이 P- 로 시작하면 지출)이 비어 오면 코드로 판정
    isExpense: typeof kind === 'string' && kind ? kind.includes('지출') : code.startsWith('P-'),
    excluded: val(page, '매출 제외') === true,
    noPayout: val(page, '크리에이터 지급 없음') === true,
    method: (val(page, '정산 방식') as string | null) ?? null,
    supplyKrw: num(page, '공급가(원)'),
    supplyJpy: num(page, '공급가(엔)'),
    currency: CURRENCIES.includes(str(page, '통화')) ? (str(page, '통화') as Currency) : null,
    totalKrw: num(page, '합계(원)'),
    totalJpy: num(page, '합계(엔)'),
    vatKrw: num(page, '부가세(원)'),
    expectedCost: num(page, '예상 원가(원)'),
    bundle: first(page, '묶음 대표 계약'),
    voucher: (val(page, '수출바우처') as string | null) ?? null,
    preText: str(page, '선금 금액'),
    postText: str(page, '잔금 금액'),
    preDate: day(page, '선금 입금일'),
    postDate: day(page, '잔금 입금일'),
    preDue: day(page, '선금 정산일'),
    postDue: day(page, '잔금 정산일'),
    contractDate: day(page, '계약일자'),
    startDate: day(page, '시작일'),
    link: (val(page, '계약서 링크') as string | null) ?? null,
    unsigned: title.startsWith('(서명 전) '),
    dueGuess: str(page, '비고').includes('정산일 임의'),
    twikr: str(page, '비고').includes('공급자 트위커'),
  }
}

export function toPayout(page: Page): Payout {
  const cur = val(page, '통화') as string | null
  return {
    id: page.id,
    pid: num(page, '지급 ID'),
    name: str(page, '제목') || '(이름 없음)',
    status: str(page, '상태') || '대기',
    currency: cur && CURRENCIES.includes(cur) ? (cur as Currency) : null,
    amount: num(page, '지급액'),
    krwBilled: num(page, '원화 청구액'),
    sentDate: day(page, '송금일'),
    reqDate: day(page, '송금 요청일'),
    contractId: first(page, '수입 계약'),
    blocked: (val(page, '막힌 사유') as string[] | null) ?? [],
    notContract: val(page, '계약 아님') === true,
    vat: (val(page, 'VAT') as string | null) ?? null,
    deduction: (val(page, '공제 유형') as string | null) ?? null,
    creatorIds: (val(page, '크리에이터') as string[] | null) ?? [],
    payeeId: first(page, '수취인'),
    price: num(page, '매출 단가'),
    note: str(page, '비고'),
    dueOn: day(page, '송금 예정일'),
    dueManual: str(page, '비고').includes('송금 예정일 임의'),
  }
}

export type FinanceData = {
  contracts: Contract[]
  payouts: Payout[]
  ig: Record<string, string> // 크리에이터 리스트 페이지 id → 인스타 URL
  igError: string | null
  fetchedAt: string
  bankLinks: BankLink[] // 은행 원장 입금 줄의 계약 연결(일부 입금 차감, 바우처 고객사 부가세)
  bankError: string | null
  alias: Record<string, string> // 계약 담당자 표기 → 구성원 전체 이름(ownerAlias). 구성원 DB를 못 읽으면 빈 표(이름 원문 그대로)
  aliasError?: string | null // 구성원 DB를 못 읽어 담당자 이름을 별칭으로 묶지 못한 이유(이 칸이 없던 캐시 값은 undefined)
  expenses?: Expense[] // 결재 개인지출(승인, 처리함 끝) 4개월 전부터, 승인 시각과 원화 금액만(이름 없음). 자금 캘린더 개인지출 정산 줄
  recurring?: Recurring[] // 정기지출 항목(진행중, 월, 예상 금액 있음). 자금 캘린더 정기 운영비 예정 줄
  recurOpen?: RecurringOpen[] // 그 항목에 걸린 경영지원 지급 DB 미송금 행
  arrears?: Arrears[] // 경영지원 지급 DB 체납 미송금 행(세금, 4대보험). 자금 캘린더 오늘 출금
  recurError?: string | null
  ledger?: LedgerLine[] // 은행 원장 13개월 전 1일부터 전 줄(받는 사람 이름 없음, 고정비 분류). 자금 캘린더 고정비, 잔액 기준점. 이 칸이 없던 캐시 값은 undefined
  ledgerError?: string | null
  left?: Record<string, string> // 구성원 DB 「퇴사일」(마지막 근무일, YYYY-MM-DD)이 있는 사람: 이름 -> 퇴사일. 퇴사 판단은 「재직」 칸이 아니라 이 날짜(인혁 261214). 구성원 DB를 못 읽으면 빈 표
}

/** 은행 원장(Supabase bank_transactions, RLS로 service_role만 읽음) 입금 줄 가운데 계약 연결이 있는 줄의 links를 펼침.
 * 일부 입금(kind 공급가, 부가세)과 사람 판정 필요(ambiguous)만 model이 쓰고, 나머지 확정 줄은 노션 입금일로 이미 반영됨 */
async function readBankLinks(): Promise<BankLink[]> {
  const sb = createAdminClient()
  const out: BankLink[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('bank_transactions').select('id, at, links').eq('direction', '입금').contains('links', JSON.stringify([{ db: 'contract' }])).order('id').range(from, from + 999)
    if (error) throw new Error(`은행 원장 조회 실패: ${error.message}`)
    for (const row of data ?? []) for (const l of (row.links ?? []) as BankLink[]) if (l?.db === 'contract' && l.page) out.push({ ...l, at: row.at ? String(row.at).slice(0, 10) : undefined })
    if ((data ?? []).length < 1000) return out
  }
}

/** 은행 원장 전 줄(13개월 전 1일부터). 받는 사람 이름(who)은 세금 분류에만 쓰고 싣지 않음(급여 줄에 직원 이름이 찍힘) */
/** 결재 개인지출(hr_requests form expense, 승인 끝난 것). 승인 시각 = 마지막 서명, 없으면 단계 시각, 신청 시각 */
async function readExpenses(): Promise<Expense[]> {
  const d = new Date()
  const since = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 4, 1)).toISOString()
  const { data, error } = await createAdminClient().from('hr_requests').select('amount_krw, steps, stage_at, created_at').eq('form', 'expense').in('status', ['approved', 'done']).gte('created_at', since).limit(2000)
  if (error) throw new Error(`개인지출 조회 실패: ${error.message}`)
  const kst = (t: string) => new Date(Date.parse(t) + 9 * 3_600_000).toISOString().slice(0, 10)
  return (data ?? []).filter((x) => x.amount_krw != null).map((x) => {
    const signed = ((x.steps ?? []) as { at?: string }[]).map((s) => s.at).filter((t): t is string => !!t)
    return { at: kst(signed.length ? signed.sort().at(-1)! : x.stage_at ?? x.created_at), krw: Number(x.amount_krw) }
  })
}

async function readLedger(recur: { name: string; names: string[]; ids: string[] }[] = []): Promise<LedgerLine[]> {
  const sb = createAdminClient()
  const d = new Date()
  const since = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() - 13, 1)).toISOString().slice(0, 10)
  const out: LedgerLine[] = []
  const who: (string | null)[] = []
  const ids: string[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb.from('bank_transactions').select('id, at, account, currency, direction, amount, balance, who, match_status, match_reason').gte('at', since).order('id').range(from, from + 999)
    if (error) throw new Error(`은행 원장 조회 실패: ${error.message}`)
    for (const x of data ?? []) if (x.at && x.amount != null) {
      out.push({ at: String(x.at).replace('T', ' ').slice(0, 19), account: x.account, currency: x.currency, dir: x.direction, amount: Number(x.amount), balance: x.balance == null ? null : Number(x.balance), cat: ledgerCat(x.direction, x.match_status, x.match_reason, x.who) })
      who.push(x.who)
      ids.push(x.id)
    }
    if ((data ?? []).length < 1000) break
  }
  // 정기지출 항목 이름 붙이기(이름은 줄에 싣지 않음). 은행 표기는 지급 행에 이어진 출금의 받는 사람으로 배움(NH노동법률, ITOA렌탈처럼 거래처명과 다른 것)
  const items = recur.map((x) => ({ name: x.name, names: [...x.names, ...ids.flatMap((id, i) => (x.ids.some((p) => id.startsWith(p)) && who[i] ? [who[i]!] : []))] }))
  if (items.length) out.forEach((l, i) => { if (l.dir === '출금') { const m = recurItems(who[i], items); if (m.length) l.items = m } })
  return out
}

/** 정기지출 항목 DB(진행중, 납부 주기 월, 예상 금액 있음)와 그 항목에 걸린 경영지원 지급 DB 행. 미송금은 송금 요청, 확인 필요 가운데 원장 ID와 송금일이 빈 행 */
async function readRecurring(notion: Client) {
  const [ms, ps] = await Promise.all([queryAll(notion, RECUR_DS), queryAll(notion, GA_PAY_DS)])
  const items = ms.filter((x) => str(x, '상태') === '진행중' && str(x, '납부 주기') === '월' && (num(x, '예상 금액') ?? 0) > 0)
  const byId = new Map(items.map((x) => [x.id, str(x, '항목명')]))
  const recurring: Recurring[] = items.map((x) => ({ name: str(x, '항목명'), day: payDay(str(x, '결제일')), krw: num(x, '예상 금액')! }))
  const match = items.map((x) => ({ name: str(x, '항목명'), names: [str(x, '예금주'), str(x, '거래처')].filter(Boolean),
    ids: ps.filter((p) => first(p, '항목') === x.id).map((p) => str(p, '원장 ID')).filter((s) => s && !s.startsWith('card:')) }))
  const recurOpen: RecurringOpen[] = ps.flatMap((p) => {
    const name = byId.get(first(p, '항목') ?? '')
    const date = day(p, '수신일') ?? day(p, '납기일')
    const krw = num(p, '청구 금액') ?? 0
    return name && date && krw > 0 && ['송금 요청', '확인 필요'].includes(str(p, '상태')) && !str(p, '원장 ID') && !day(p, '송금일') ? [{ name, date, krw, title: str(p, '내용') }] : []
  })
  // 체납(인혁 261214): 코리너스글로벌, 내용에 「체납」, 미송금(송금일이나 원장 ID가 생기면 빠짐). 세금 납기(인혁 261216): 체납 아니어도 납기일 있는 미송금 행. 분류와 일부 납부 빼기는 arrearsItems
  const arrears: Arrears[] = ps.flatMap((p) => {
    const arr = str(p, '내용').includes('체납')
    const due = arr ? null : day(p, '납기일')
    return (arr || due) && str(p, '법인') === '코리너스글로벌' && ['송금 요청', '확인 필요'].includes(str(p, '상태')) && !str(p, '원장 ID') && !day(p, '송금일') && (num(p, '청구 금액') ?? 0) > 0
      ? [{ payee: str(p, '거래처'), title: str(p, '내용'), krw: num(p, '청구 금액')!, note: str(p, '비고'), due }] : []
  })
  return { recurring, recurOpen, match, arrears }
}

export async function loadFinance(env: Record<string, string | undefined>): Promise<FinanceData> {
  const token = env.NOTION_FINANCE_TOKEN ?? env.NOTION_TOKEN
  const contractDs = env.NOTION_CONTRACT_DS_ID
  const payoutDs = env.NOTION_PAYOUT_DS_ID
  if (!token || !contractDs || !payoutDs) {
    throw new Error('환경변수 없음: NOTION_TOKEN(또는 NOTION_FINANCE_TOKEN), NOTION_CONTRACT_DS_ID, NOTION_PAYOUT_DS_ID')
  }
  const notion = new Client({ auth: token })
  let igError: string | null = null
  let aliasError: string | null = null
  const [c, p, cr, mb] = await Promise.all([
    queryAll(notion, contractDs).catch((e) => {
      throw new Error(`Contract DB 조회 실패: ${e?.status ?? ''} ${e?.code ?? e?.message ?? e}`)
    }),
    queryAll(notion, payoutDs).catch((e) => {
      throw new Error(`지급내역 DB 조회 실패: ${e?.status ?? ''} ${e?.code ?? e?.message ?? e}`)
    }),
    // 인스타 핸들만 쓰므로 못 읽어도 나머지는 계속
    queryAll(notion, env.NOTION_CREATOR_DS_ID ?? '2f601ca3-e480-80c0-82a3-000b7f67640d').catch((e) => {
      igError = `크리에이터 리스트 조회 실패: ${e?.status ?? ''} ${e?.code ?? e?.message ?? e}`
      return [] as Page[]
    }),
    // 담당자 별칭 표만 쓰므로 못 읽어도 나머지는 계속. 출퇴근 화면과 같은 DB, 같은 토큰(NOTION_TOKEN). 퇴사자 이름으로 남은 계약이 있어 재직 필터 없이 전부
    queryAll(new Client({ auth: env.NOTION_TOKEN }), MEMBER_DS).catch((e) => {
      console.error(`구성원 DB 조회 실패, 담당자 이름 원문 그대로: ${e?.status ?? ''} ${e?.code ?? e?.message ?? e}`)
      aliasError = `구성원 DB 조회 실패: ${e?.status ?? ''} ${e?.code ?? e?.message ?? e}`
      return [] as Page[]
    }),
  ])
  const ig: Record<string, string> = {}
  for (const x of cr) {
    const u = val(x, '인스타') as string | null
    if (u) ig[x.id] = u
  }
  // 운영 대시보드 시트 계약 합치기는 끔(인혁 261113: 시트가 더하던 3건이 노션 계약과 겹쳐 매출채권이 두 번 잡힘). sheet.ts는 남겨 둠
  const contracts = c.map(toContract)
  // 원장을 못 읽어도 노션만으로 계속(일부 입금 차감 없이 회차 전액을 받을 돈으로)
  let bankLinks: BankLink[] = []
  let bankError: string | null = null
  try {
    bankLinks = await readBankLinks()
  } catch (e) {
    bankError = e instanceof Error ? e.message : String(e)
  }
  let ledger: LedgerLine[] = []
  let ledgerError: string | null = null
  let expenses: Expense[] = []
  // 정기지출 항목을 못 읽으면 정기 운영비는 지금처럼 석 달 중앙값으로만(원장, 나머지 화면은 계속)
  let recurError: string | null = null
  const recur = await readRecurring(notion).catch((e) => {
    recurError = `정기지출 항목, 경영지원 지급 DB 조회 실패: ${e?.status ?? ''} ${e?.code ?? e?.message ?? e}`
    return { recurring: [] as Recurring[], recurOpen: [] as RecurringOpen[], match: [], arrears: [] as Arrears[] }
  })
  try {
    ;[ledger, expenses] = await Promise.all([readLedger(recur.match), readExpenses().catch((e) => {
      console.error(e instanceof Error ? e.message : e) // 개인지출 줄만 빠지고 원장은 계속
      return [] as Expense[]
    })])
  } catch (e) {
    ledgerError = e instanceof Error ? e.message : String(e)
  }
  return { contracts, payouts: bindPayeeByName(p.map(toPayout)), ig, igError, fetchedAt: new Date().toISOString(), bankLinks, bankError, aliasError, ledger, ledgerError, expenses, recurring: recur.recurring, recurOpen: recur.recurOpen, arrears: recur.arrears, recurError,
    alias: ownerAlias(mb.map((x) => ({ name: str(x, '이름'), aka: String(val(x, '표기') ?? '').split(',') }))),
    left: Object.fromEntries(mb.map((x) => [str(x, '이름'), day(x, '퇴사일')] as const).filter(([n, d]) => n && d)) as Record<string, string> }
}

/** 수취인 관계가 빈 지급(2025 소급 행 등)은 같은 제목의 수취인이 전체에서 하나뿐일 때만 그 수취인으로 묶음. 둘 이상이면 동명이인일 수 있어 그대로(261113 감사 #12).
 * payeeId는 creatorKey만 쓰므로 여기서 한 번 채우면 크리에이터 탭, 정산 마스터, 자금 캘린더가 같이 따라옴 */
export function bindPayeeByName(ps: Payout[]): Payout[] {
  const by = new Map<string, Set<string>>()
  for (const p of ps) if (p.payeeId) by.set(nameKey(p.name), (by.get(nameKey(p.name)) ?? new Set()).add(p.payeeId))
  return ps.map((p) => {
    const s = p.payeeId ? null : by.get(nameKey(p.name))
    return s?.size === 1 ? { ...p, payeeId: [...s][0] } : p
  })
}

import type { DealK } from './finance/model'
// 경영진 보고서 비공개 버킷. 정책은 supabase/migrations 의 admin_reports 마이그레이션
export const REPORTS_BUCKET = 'admin-reports'

// brain-weekly(~/brain agenda/weekly.py payload)가 올리는 화면 데이터. 글자는 날것, 색은 의미 키
export type Seg = { v: number; c?: ColorKey; o?: number }
export type ColorKey = 'c1' | 'c2' | 'c3' | 'c4' | 'ok' | 'bad' | 'hum'
export type Legend = { t: string; c: ColorKey; o?: number }
export type Ref = { text: string; href?: string }

export type WeeklyReport = {
  version: 1
  title: string
  period: { start: string; end: string; today: string }
  generated_at: string
  tiles: { label: string; value: string[]; sub?: string; href?: string; alert?: boolean; bars: Seg[][]; legend: Legend[] }[]
  decisions: { title: string; amount: string; note: string; bullets: string[]; ask: string[]; href: string | null }[]
  more: string[]
  sales: { bars: { label: string; v: number; text: string }[]; lines: string[] }
  funds: { bars: { label: string; count: number; v: number; text: string; late: boolean }[]; lines: string[] }
  people: { caption: string; legend: Legend[]; bars: { label: string; text: string; v: number; parts: Seg[] }[]; lines: string[] }
  evidence: { text: string; refs?: Ref[] }[]
  // 10/26 회차부터. 그 전 보고서에는 없다
  voucher?: {
    value: string
    sub: string
    steps: { bar: Seg[]; legend: Legend[] }
    money: { bar: Seg[]; legend: Legend[] }
    rows: { name: string; tag: string; amount: string; pre: string; post: string; step: string; end: string; note: string; alert: boolean }[]
    lines: string[]
    done: string
  }
  // 10/26 이후 회차부터. 퍼널 신호등(색은 마감된 지난달 기준, light 가 null 이면 색 없는 참고 줄)
  funnel?: {
    month: string
    mtd: string
    // 10/28 이후 회차부터: 색 기준과 비교 숫자 설명 한 줄. 없으면 옛 문장(지난달 마감 색, 이번 달 진행)
    head?: string
    // 10/29 이후 회차부터: 그 달 주차(월요일마다, 첫 월요일 앞은 1주). 있으면 줄의 mtd 는 지난달 같은 기간 비교(펼친 칸)
    weeks?: { label: string; span: string }[]
    // define, imply 는 10/28 이후 회차부터(카드를 누르면 펼침). week 는 이번 주차 값, weeks 는 주차별 값(weeks 와 같은 순서)
    rows: { group: string; label: string; value: string; target: string; mtd: string; note: string; rate: number | null; light: 'green' | 'yellow' | 'red' | null; define?: string; imply?: string; week?: string; weeks?: string[]; partial_cost?: boolean }[] // partial_cost: 지급이 덜 붙어 높게 나오는 계약 단위 칸(추이 파일 tree)
    lines: string[]
  }
}

// 키 weekly-report-YYMMDD-YYMMDD.json 에서 기간을 읽는다. 모양이 다른 키는 목록에 안 띄우고 열지도 않는다
const KEY = /^weekly-report-(\d{2})(\d{2})(\d{2})-(\d{2})(\d{2})(\d{2})\.json$/

export function parseReportKey(name: string) {
  const m = KEY.exec(name)
  if (!m) return null
  const [, y1, m1, d1, y2, m2, d2] = m
  return { start: `20${y1}-${m1}-${d1}`, end: `20${y2}-${m2}-${d2}`, title: `주간 경영 리포트 ${+m1}/${+d1}~${+m2}/${+d2}` }
}

// brain-weekly 가 신호등과 같은 계산으로 올리는 월별 추이(재무 탭 「지표 모니터링」). 배열은 months 와 같은 순서
export const TREND_KEY = 'funnel-trend.json'
export type FunnelTrend = {
  version: 1
  generated_at: string
  today: string
  months: string[]
  // repeat_amt(재계약 공급가 합, 원), repeat_x(직전 계약 대비 배수)는 11/10 이후 파일부터
  // repeat_pace(재계약 진도: 진도 곳 수, 코호트 곳 수, 말일 뒤 경과일, 기준선 비율)는 11/25 이후 파일부터, 열린 코호트 달만 값
  deals: { goal: number; goals?: number[]; repeat_goal: number; new: number[]; repeat: number[]; repeat_amt?: number[]; repeat_amt_goal?: number; repeat_x?: (number | null)[]; repeat_pace?: { a: (number | null)[]; n: (number | null)[]; days: (number | null)[]; base: (number | null)[] } }
  ontime: { a: number[]; k: number[] } // 기한 내 회수율. 11/9 배포 뒤 회차부터 공급가 금액(원), 그 전은 회차 건수
  remit: { a: number[]; k: number[] }
  // 컨택월 코호트. ripe 가 false 인 달(말일이 60일 안 지남)은 수주율을 그리지 않는다
  leads: Record<string, { n: number[]; won: number[]; ripe: boolean[]; new?: number[] }> | null // new: 신규 리드 막대(홈페이지는 사이트 문의), n: 수주율 코호트
  // 월간파이낸스 정본의 달별 값. % 단위는 비율(1 = 100%)
  // adj 는 그 달까지 3개월 합으로 낸 보정값(현금 기준 시차를 평평하게). 인당 매출에는 없다
  health: { label: string; unit: '%' | '원'; goal: number; goals?: (number | null)[]; low: boolean; v: (number | null)[]; adj?: (number | null)[] }[] | null
  // 12/13 이후: 판관비 계정별 달별 금액(정본 「월간손익(계정별)」 탭, 인건비는 소계 한 줄). 정본 읽기 실패면 null
  sga_items?: Record<string, (number | null)[]> | null
  // 11/17 이후: 하이라키 지도 금액 칸(영업이익, 공헌이익, 고정비, 인건비, 공헌이익률, 건당 매출). 보고서 신호등 줄과 같은 모양, 정본 마지막 달 값
  tree?: NonNullable<WeeklyReport['funnel']>['rows'] | null
  // 11/17 이후: 달별 금액 칸(정본에 있는 달마다, 'YYYY-MM' → 줄)과 노션 「하이라키 액션」 달별 기록
  tree_months?: Record<string, NonNullable<WeeklyReport['funnel']>['rows']> | null
  // 12/2 이후: 정본 전 달도 tree_months 에 있음(그 달 정본 칸 value 는 null). canon: 정본 있는 달, upto: 진행 중인 달의 기준일(YYYY-MM-DD)
  tree_meta?: Record<string, { canon: boolean; upto: string | null }> | null
  // 261207 주간 개선 고리: due 완료일(YYYY-MM-DD), expect 기대 개선 달(YYYY-MM), cause 원인(실행 부족, 가설 오류), state 이행(진행, 완료, 미완, 폐기). 옛 파일엔 없음
  actions?: Record<string, { box: string; team: string; title: string; text: string; who: string; due?: string | null; expect?: string | null; cause?: string | null; state?: string | null }[]> | null
  // 11/30 이후: 안건별 정담당(유니크코드 → 정본 이름, 운영보드 우선, 없으면 계약 담당자(정), 퇴사자 인계 반영, 미배정이면 키 없음)과 사람 단면(재무 「담당자」 탭 분기 한 장)
  deal_owner?: Record<string, string[]> | null
  people?: People | null
  // 261214 이후: 이 달 목표 사슬(brain goals, 그 달 1일 운영 인원 × 1인 30석, 고정 입력). 매출 바텀업 맨 위 줄과 하이라키 안건 수 목표가 같은 값
  goal?: { month: string; n: number; seats: number; deals: number; sales: number; cm: number; op: number; new: number } | null
  // 261216 이후: 구간 세 선(brain band_lines, 손으로 정한 운영 인원 기준). be, floor, goal 은 300만 미만부터 네 구간 정수 %, be_all 은 목표 매출 기준 전사 손익분기 %,
  // now 는 같은 고정비 ÷ 지금 매출(계약 단위 3개월 평균) %. now 는 표시만, 선은 움직이지 않음
  // deal 은 안건별 하한 식의 상수(brain deal_lines, 261216 2차 뒤). 없으면 견적 계산기가 빈 화면
  // small 은 300만 미만 1인, 다인 손익분기(표시만, 하한과 목표는 300만 미만 줄 그대로). share 는 건수 비중
  band_lines?: { n: number; be: number[]; floor: number[]; goal: number[]; be_all: number; now: number | null; deal?: DealK
    small?: { rows: { label: string; share: number; heads: number; price: number; be: number }[]; total: number } } | null
  // 10/29 이후: 리포트 주 끝에서 거슬러 월~일 13주. 송금은 그 주 일요일 시점 값, leads 는 Lead Status 읽기 실패면 null
  weeks?: {
    start: string[]
    end: string[]
    deals: { new: number[]; repeat: number[] }
    ontime: { a: number[]; k: number[] } // 위 ontime 과 같은 단위(11/9 배포 뒤 공급가 금액)
    remit: { a: number[]; k: number[] }
    leads: Record<string, number[]> | null
  }
}

// 사람 단면(추이 파일 people). 달은 지도 칸과 같은 계약 기준일 달(구간별 최소 마진 미달 proc.margin 만 입금 달), 건수는 정담당 n분의 1이라 소수. 「미배정」, 「인계 미지정」도 한 행씩
// deal_list 의 supply, contrib 는 계약 전체 값이고 사람 몫은 × share. rep_list(재계약, 계약 기준일 달) amt 도 계약 전체 값, rep_amt = Σ amt × share
export type PersonDeal = { code: string; corp: string; share: number; supply: number; contrib: number; rep: boolean; twikr: boolean }
export type PersonRep = { code: string; corp: string; share: number; amt: number }
export type PersonItem = { code: string; name: string; share?: number; month?: string; kind?: string }
// heads 는 센 크리에이터 수(인원 미상이면 1, unknown true). stale_list.heads(미상 0)와 다름. 날짜는 ISO, 없으면 "". src 는 인원 출처 「계약」, 「확보」, 「지급」, 모르면 ""(brain 261129 이후, 전 파일엔 없음)
export type LoadDeal = { code: string; name: string; page_id: string; status: string; soon: boolean; heads: number; unknown: boolean; share: number; start: string; end: string; est: boolean; capped?: boolean; src?: string }
export type SettleDeal = { code: string; name: string; page_id: string; status: string; owners: string[]; heads: number; end: string }
export type People = {
  months: string[]
  rows: {
    name: string
    status: '재직' | '퇴사' | ''
    roles: string[]
    joined?: string | null // 입사일(구성원 DB). 주별 칸에서 입사 전 주는 회색 빈칸, 261203 전 파일엔 없음
    ops_from?: string | null // 구성원 DB 운영 투입일(brain 261214 이후). 비면 기능 「운영」 재직자는 바로 운영 인원
    ops_to?: string | null // 구성원 DB 운영 종료일(brain 261214 이후). 이날부터 운영 인원에서 빠짐
    wait?: string // 사이트 opsRoster 가 붙임: 운영 투입일 전 꼬리표(「2월 합류」), 있으면 흐린 줄이고 운영 인원에서 빠짐
    out?: boolean // 사이트 opsRoster 가 붙임: 운영 종료일이 지난 재직자(안건 0건이어도 그 밖 담당에 보임)
    m: Record<string, { deals: number; supply: number; contrib: number; rep_n: number; rep_amt: number; twikr_est: number; deal_list: PersonDeal[]; rep_list?: PersonRep[] }>
    proc: { exc: PersonItem[]; late_creator: PersonItem[]; blocked: PersonItem[]; margin?: PersonItem[] } // margin: 구간별 최소 마진 미달(입금 달), 261127 전 파일엔 없음
    open: { backlog: PersonItem[]; open: PersonItem[] }
    // 리소스 게이지: 지금 진행 중 안건의 크리에이터 수 합(heads, 인원 미상 안건은 1명으로 셈), 안건 수(deals), 그중 인원 미상(unknown). 모두 정담당 n분의 1
    // deal_list: 게이지 행 펼침용 진행 중 + 곧 시작 안건(brain 추가 전 파일엔 없음). 합: Σ heads×share = heads + ahead.soon_heads, Σ share = deals + ahead.soon
    load?: { heads: number; deals: number; unknown: number; deal_list?: LoadDeal[] }
    // 리소스 예측(261127 이후): ahead_at 날짜마다 아직 진행 중일 크리에이터 수(at, 종료일 지남과 미상 포함), 추정 종료로 풀린 몫(est_freed),
    // 종료일 지남이나 미상이라 모든 칸을 차지하는 몫(stale)과 그 안건, 곧 시작(진행 전, 섭외 중) 건수(soon), 인원(soon_heads, 미상 1명), 그중 인원 미상 건수(soon_unknown, 261128 이후)
    // brain 묶음 2(261129 이후): soon_nodate(시작일 없는 곧 시작 인원)와 그 안건 nodate_list, stale_list.capped(종료일을 시작일 + 60일로 자름)
    ahead?: { at: number[]; est_freed: number[]; stale: number; soon: number; soon_heads: number; soon_unknown?: number; soon_nodate?: number; stale_list: { code: string; name: string; page_id?: string; share: number; heads: number; end: string; est: boolean; capped?: boolean }[]; nodate_list?: { code: string; name: string; page_id?: string; share: number; heads: number }[] }
  }[]
  // brain 묶음 2(261129 이후): 지난 7일 종료일이 지나 시스템 판정으로 정산 단계로 넘어간 안건. heads 는 원값(미상 0)
  left?: { code: string; name: string; owners: string[]; heads: number; end: string }[]
  // 261202 이후: 운영보드 정산 단계(클라이언트, 인플루언서 정산 중) 안건, 유니크코드당 한 번, 종료일 순. heads 는 원값(미상 0), end 는 보드 종료일, 없으면 계약 종료일
  settle?: SettleDeal[]
  check?: Record<string, Record<string, [number, number]>> // 달마다 [사람 합, 지도 값], 주간 잡 점검용
  load_cap?: number // 한 명이 동시에 맡는 크리에이터 수 상한(곧 시작 ~ 업로드 완료)
  ahead_at?: string[] // 예측 칸 날짜(기준일 뒤 매주, 261127 이전 파일은 2, 4, 8, 12주)
  ahead_est_days?: number // 종료일 없는 안건 추정 기간(시작일 + N일)
  // l(261219~): 사람마다 그 주 안건 [유니크코드, 안건명, 석], 석 큰 순. 석 합 = v. 그 전 hist 는 없음
  hist?: { d: string; v: Record<string, number>; l?: Record<string, [string, string, number][]> }[] // 주마다 담당자별 「지금」 값(진행 중 + 곧 시작 크리에이터 수, 261129부터 쌓음). 마지막은 이 파일을 만든 실행
  past?: { d: string; v: Record<string, number>; l?: Record<string, [string, string, number][]> }[] // 261202 이후: 기준일 1~12주 전 그날을 운영보드 기간이 덮는 안건의 크리에이터 수(드랍, 보류 뺀 모든 상태로 다시 계산), 오래된 순
}

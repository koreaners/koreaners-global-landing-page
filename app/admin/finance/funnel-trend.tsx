import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { createClient } from '@/lib/supabase/server'
import { REPORTS_BUCKET, TREND_KEY, parseReportKey, type FunnelTrend, type WeeklyReport } from '@/lib/reports'
import { TrendChart, type TrendPoint } from './charts'
import { COLOR } from './colors'
import { at, eok2, Info, won2 } from './ui'
import { Dot, Goal, SignalLegend, SignalTable, goal, plain, split, type Row } from './signal-table'
import { freshRows } from './fresh-rows'

// 재무 탭 「하이라키」(탭 키 funnel 유지, 마감 달 손익 지도)와 「팀별 관리지표」(탭 키 teams, 이번 달 진도). 구 지표 모니터링을 대상별로 나눔(261130): brain-weekly 가 주간 리포트 신호등과 같은 계산으로 올린 월별 값(설계: 볼트 work/261028-정리-퍼널신호등-지표)
const C1 = COLOR.in
const C2 = COLOR.out
const C3 = COLOR.due // 셋째 계열은 무채색(C1, C2 와 색상으로 겹치지 않게)
const rate = (a: number, k: number) => (k ? (100 * a) / k : null)

// 신호등: 최신 주간 집계 파일(weekly-report-*.json)의 신호등 줄(funnel.rows)을 그대로 씀. 색 판정을 여기서 다시 하지 않아 보고서와 어긋나지 않는다

// 카드 머리의 신호등 값. 한 줄이면 제목과 같은 지표라 이름을 빼고 크게, 여러 줄이면 2칸 격자. 높이를 맞춰 아래 차트 시작선이 카드끼리 같게
function Stats({ rows, title }: { rows: Row[]; title: string }) {
  if (!rows.length) return <div className="min-h-[3.75rem]" /> // 신호등 줄이 없는 카드도 같은 높이를 비워 차트 시작선을 맞춤
  const one = rows.length === 1 && rows[0].label === title
  return (
    <div className={`grid min-h-[3.75rem] content-start gap-x-4 gap-y-3 ${rows.length > 1 ? 'grid-cols-2' : ''}`}>
      {rows.map((r) => {
        const [big, sub] = split(r.value)
        const [t, tail] = goal(r.target)
        return (
          <div key={r.label} className="min-w-0">
            {!one && (
              <p className="flex items-center gap-1.5 text-xs text-neutral-400">
                <Dot light={r.light} hollow={plain(r)} />
                <span className="truncate">{r.label.replace(/^(신규 리드|견적 발송률|수주율): /, '').replace('(계약 단위)', '(계약일 기준)')}</span>
              </p>
            )}
            <p className={`flex items-baseline gap-1.5 font-semibold tabular-nums text-neutral-50 ${one ? 'text-2xl' : 'mt-0.5 text-lg'}`}>
              {one && <Dot light={r.light} hollow={plain(r)} className="self-center" />}
              {big}
              {t && <Goal t={t} className="text-sm" />}
            </p>
            {(sub || tail) && <p className="text-xs text-neutral-500">{[sub, tail].filter(Boolean).join(', ')}</p>}
            {r.note && <p className="text-xs text-neutral-500">{r.note}</p>}
          </div>
        )
      })}
    </div>
  )
}

// 카드 하나. href 가 있으면 카드 전체가 그 상세 화면 링크(상세 화면이 있는 지표만), info 는 제목 옆 ⓘ 설명, rows 는 신호등(카드 안 점으로만, 테두리는 다른 카드와 같은 헤어라인. 261116 감사).
// note 는 차트 아래(설명 길이가 달라도 차트 시작선이 같게). 카드에 overflow-hidden 을 두지 않는다(ⓘ 말풍선이 잘림). className 은 격자 칸(넓은 카드)용
// id 는 지도 칸에서 내려오는 앵커(CHART_OF)
function Panel({ id, title, note, info, href, rows = [], className = '', children }: { id?: string; title: string; note: string; info?: string; href?: string; rows?: Row[]; className?: string; children: React.ReactNode }) {
  const card = (
    <section id={href ? undefined : id} className={`flex h-full scroll-mt-6 flex-col gap-4 rounded-xl border border-neutral-800 bg-neutral-900 p-5${href ? ' transition-colors group-hover/card:bg-neutral-800/40' : ` ${className}`}`}>
      <h2 className="flex items-center gap-1.5 text-sm font-semibold text-neutral-200">
        {title}
        {info && <Info text={info} />}
        {href && <span className="ml-auto inline-flex items-center gap-1 whitespace-nowrap text-xs font-normal text-neutral-500 group-hover/card:text-neutral-200">자세히 <ArrowRight aria-hidden className="h-4 w-4 shrink-0" /></span>}
      </h2>
      <Stats rows={rows} title={title} />
      {children}
      <p className="mt-auto border-t border-neutral-800 pt-3 text-xs leading-relaxed text-neutral-500">{note}</p>
    </section>
  )
  return href ? <Link id={id} href={href} className={`group/card block h-full scroll-mt-6 ${className}`}>{card}</Link> : card
}

// 지도 칸(구성요소, 결과)과 팀 줄 → 추이 차트 앵커. 차트가 없는 칸(건당 매출, 공헌이익률)은 링크 없음. TEAMS_TAB 차트는 팀별 관리지표 탭에 있어 그 탭 주소로
const CHART_OF: Record<string, string> = {
  영업이익: 'c-fixed', 공헌이익: 'c-fixed', 고정비: 'c-fixed', '기타 고정비': 'c-other-fixed',
  인건비: 'c-labor', 인원: 'c-labor', '인당 인건비': 'c-labor',
  '안건 수': 'c-deals', '신규 고객 첫 계약': 'c-deals', 재계약: 'c-repeat', '안건당 공헌이익': 'c-per', '재계약 금액': 'c-repeat',
  '신규 리드': 'c-leads', '수주율': 'c-win', 매출: 'c-sales',
}
const HEALTH_ID: Record<string, string> = { '고정비 ÷ 공헌이익': 'c-fixed', '인건비 ÷ 공헌이익': 'c-labor', '안건당 공헌이익': 'c-per', '인당 매출': 'c-head', 매출: 'c-sales' }
const TEAMS_TAB = ['c-deals', 'c-repeat', 'c-leads', 'c-win']
const TEAMS_URL = '/admin/finance?tab=teams'
const chartHref = (id: string) => (TEAMS_TAB.includes(id) ? `${TEAMS_URL}#${id}` : `#${id}`)
// 지도 팀 열 줄 → 팀별 관리지표 탭(그 지표 차트가 있으면 차트, 없으면 표). 보고서 줄이 없는 안내 줄(판관비 계정)은 이 탭 차트
const teamHref = (name: string, labels: string[]) => {
  const c = CHART_OF[name.replace(/\(.*\)$/, '')]
  return !labels.length ? '#c-other-fixed' : TEAMS_TAB.includes(c) ? chartHref(c) : `${TEAMS_URL}#t-lights`
}
const ToChart = ({ name, children }: { name: string; children: React.ReactNode }) =>
  CHART_OF[name] ? <a href={chartHref(CHART_OF[name])} title={TEAMS_TAB.includes(CHART_OF[name]) ? '팀별 관리지표 탭 추이 차트로' : '아래 추이 차트로'} className="underline-offset-2 hover:text-neutral-50 hover:underline">{children}</a> : <span>{children}</span>

// 하이라키 팀별 관리지표(노션 「코리너스 하이라키 지표 트리」 표와 같은 팀, 같은 순서). [번호, 보고서 줄 이름]. 값과 색은 보고서 줄 그대로
const TEAMS: [string, [string, string][]][] = [
  ['PM', [['', '신규 리드: 아웃바운드 영업'], ['', '견적 발송률: 아웃바운드 영업'], ['', '견적 발송률: 크리에이터 경유'], ['', '견적 발송률: 홈페이지 문의'], ['', '수주율: 아웃바운드 영업'], ['', '수주율: 크리에이터 경유'], ['', '수주율: 홈페이지 문의'], ['', '단계 체류'], ['', '견적까지 일수'], ['', '「바로 미팅」 리드 우리 대기'], ['', 'PM 활동 최댓값'], ['', '수주 질'], ['', '300만 원 미만 계약 비중'], ['', '광고 수주 금액'], ['', '기한 내 회수율']]], // PM 활동 최댓값은 노션 트리 밖 채용 기준 PM 포화 신호(메일 회신 + 새 고객 카톡방, 인혁 261207 오후), 견적까지 일수와 「바로 미팅」 리드 우리 대기는 응대 속도 관리지표(인혁 261207). // 크리에이터 경유 신규 리드와 공헌이익률은 Ops(인혁 261127: 문의 양은 소속 크리에이터 관리에서, 원가는 Ops가 정함). GA(경영지원)는 PM에 묶인 팀이고 따로 지표 없음(인혁 261127)
  ['공동', [['', '3개월 내 재계약률'], ['', '재계약 진도'], ['', '재계약 금액']]], // 재계약은 두 팀 공동 결과(설계 261125)
  ['운영', [['', '신규 리드: 크리에이터 경유'], ['', '상태별 기한 준수율'], ['', '업로드 일정 준수율'], ['', '적체 안건'], ['', '운영 사유로 막힌 지급'], ['', '절차 예외: 계약 연결'], ['', '절차 예외: 계약서 링크'], ['', '사후 크리에이터 계약'], ['', '공헌이익률'], ['', '구간별 최소 마진 미달 안건'], ['', '인당 처리 안건(운영)']]],
  ['전략실', [['', '신규 리드: 홈페이지 문의'], ['', '인당 매출'], ['', '전사 인당 안건'], ['', '인건비 ÷ 공헌이익'], ['', '기타 고정비'], ['', '송금 처리율']]],
]
// 이름이 바뀐 보고서 줄: 새 이름 줄이 없으면(옛 보고서) 옛 이름 줄을 읽음. 화면 이름은 새 이름
const OLD_LABEL: Record<string, string> = { '전사 인당 안건': '인당 처리 안건' }
const rowOf = (by: Map<string, Row>, l: string) => by.get(l) ?? by.get(OLD_LABEL[l] ?? '')
// 표에만 붙이는 화면 이름(보고서 줄 이름은 그대로 찾음): 광고 수주 금액은 지도 정본 줄처럼 CC 지표
const SHOW: Record<string, string> = { '광고 수주 금액': '광고 수주 금액 (CC)' }

// 액션의 「지표 칸」이 이 줄 것인가: 이름이 같거나, 경로별 줄(「수주율: 아웃바운드 영업」)의 앞 이름(「수주율」)
const actOn = (label: string) => (a: Act) => a.box === label || label.startsWith(`${a.box}:`) || label.startsWith(`${a.box}(`)

function TeamLights({ rows, acts = [], failed }: { rows: Row[]; acts?: Act[]; failed?: boolean }) {
  const by = new Map(rows.map((r) => [r.label, r]))
  return (
    <section id="t-lights" className="scroll-mt-6 rounded-xl border border-neutral-800 bg-neutral-900">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-neutral-800 px-5 py-3.5">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-neutral-200">
          팀별 관리지표
          <Info text="노션 「코리너스 하이라키 지표 트리」의 팀별 관리지표. 목표 근거는 각 지표 ⓘ. 회색 점은 원천 칸이 아직 없거나 읽지 못해 값이 없는 지표(목표는 잠정), 빈 점은 값은 있지만 표본이 작은 코호트(20곳 미만) 등으로 색을 매기지 않은 참고 값" />
        </h2>
        <SignalLegend className="sm:ml-auto" />
      </div>
      <div className="px-5 pb-4">
        <SignalTable groups={TEAMS.map(([team, items]) => [team, items.map(([code, label]) => {
          const row = rowOf(by, label)
          return { code, label: SHOW[label] ?? label, row, badge: <ActBadge acts={acts.filter(actOn(label))} red={row?.light === 'red'} /> }
        })])} missing={failed ? '주간 리포트를 읽지 못했습니다' : '다음 주간 리포트부터'} />
      </div>
    </section>
  )
}

// 하이라키 지도: 노션 「코리너스 하이라키 지표 트리」 구조도와 같은 배치(팀별 관리지표 → 구성요소 → 영업이익)에 라이브 값과 색을 얹음
// (설계: 볼트 work/261116-설계-어드민-하이라키-지도). 금액 칸은 추이 파일 tree(정본 마지막 달), 나머지는 최신 보고서 신호등 줄. 값과 색은 brain-weekly 그대로.
// 가로는 상자 폭 비율(%), 세로는 px. 선은 같은 좌표의 SVG(가로만 늘어남). +, ×, − 는 값끼리 계산이 맞음(건당 매출은 계약 단위 줄이 있으면 그 값, 없으면 정본 값)
// 팀 지표: [슬롯, 팀, [[줄 이름, 보고서 줄 이름들]]]. 그 슬롯 칸(1열, 슬롯 6은 기타 고정비)의 팀 칩과 앞 단계 점이 읽음(노션 구조도의 팀 상자와 같은 자리). 경로별 지표는 한 줄에 아웃바운드, 크리에이터, 홈페이지 순(크리에이터 경유 신규 리드는 Ops, 홈페이지는 전략실 몫)
const CH = ['아웃바운드 영업', '크리에이터 경유', '홈페이지 문의']
const TEAM_BOX: [number, string, [string, string[]][]][] = [
  [0, 'PM', [['신규 리드', [`신규 리드: ${CH[0]}`, '', '']], ['견적 발송률', CH.map((c) => `견적 발송률: ${c}`)], ['수주율', CH.map((c) => `수주율: ${c}`)], ['단계 체류', ['단계 체류']]]],
  [0, '운영', [['신규 리드(크리에이터 경유)', ['신규 리드: 크리에이터 경유']]]],
  [0, '전략실', [['신규 리드(홈페이지 문의)', ['신규 리드: 홈페이지 문의']]]],
  [1, '공동', [['3개월 내 재계약률', ['3개월 내 재계약률']], ['재계약 진도', ['재계약 진도']], ['재계약 금액', ['재계약 금액']]]],
  [1, '운영', [['상태별 기한 준수율', ['상태별 기한 준수율']], ['업로드 일정 준수율', ['업로드 일정 준수율']], ['적체 안건', ['적체 안건']], ['운영 사유로 막힌 지급', ['운영 사유로 막힌 지급']], ['절차 예외 (계약, 계약서)', ['절차 예외: 계약 연결', '절차 예외: 계약서 링크']], ['사후 크리에이터 계약', ['사후 크리에이터 계약']]]],
  [2, 'PM', [['수주 질', ['수주 질']], ['300만 원 미만 계약 비중', ['300만 원 미만 계약 비중']], ['광고 수주 금액 (CC)', ['광고 수주 금액']]]],
  [3, '운영', [['공헌이익률', ['공헌이익률(계약 단위)']], ['구간별 최소 마진 미달 안건', ['구간별 최소 마진 미달 안건']]]],  // 공헌이익률: 정본 「공헌이익률」(현금)이 같은 이름 보고서 줄을 덮어써서 계약 단위 줄을 직접
  [4, '전략실', [['인당 매출', ['인당 매출']], ['전사 인당 안건', ['전사 인당 안건']]]],
  [4, '운영', [['인당 처리 안건(운영)', ['인당 처리 안건(운영)']]]],
  [5, '전략실', [['인건비 ÷ 공헌이익', ['인건비 ÷ 공헌이익']]]],
  [6, '전략실', [['판관비 계정별 추이는 아래 차트', []]]],
]
// 팀 상자 색: PM 파랑, Ops 보라, 전략실 분홍(노션 구조도의 주황·초록은 신호등과 헷갈려 바꿈). [상자, 팀 이름]
const TONE: Record<string, [string, string]> = {
  공동: ['border-neutral-700', 'text-neutral-400'], // 공동 결과는 어느 팀 색도 아님
  'PM': ['border-sky-800', 'text-sky-300'], 운영: ['border-violet-800', 'text-violet-300'], 전략실: ['border-pink-800', 'text-pink-300'], // 261203: 신호등 노랑, 초록과 안 겹치게 파랑, 보라, 분홍
}
// 옛 팀 이름(노션 「하이라키 액션」 팀 칸 등에 남은 값) -> 지금 묶음 이름
const TEAM_ALIAS: Record<string, string> = { 영업팀: 'PM', 운영팀: '운영', Ops: '운영', '영업팀, 운영팀 공동': '공동' }
const teamName = (t: string) => TEAM_ALIAS[t] ?? t
const tone = (t: string) => TONE[teamName(t)] ?? TONE['공동']
// 슬롯(1열 칸 한 줄) 높이는 칸 높이로만 정함. 팀 상자 열이 슬롯을 늘리던 것은 칩으로 바꿈(인혁 261218 「너무 위아래로 길어서」)
// ponytail: 고정 144px. 빨간 칸(앞 단계 줄) 둘이 위아래로 붙어도 안 겹치는 높이(261218 12월: 1280 창에서 칸 이름 줄이 배지로 두 줄인 칸 150px + 132px).
// 칸에 줄이 더 늘면 슬롯을 칸 높이로 계산
const SLOT = Array<number>(7).fill(144)
const TOP = 30
const SY = SLOT.map((_, i) => TOP + SLOT.slice(0, i).reduce((a, b) => a + b, 0))
const CY = SLOT.map((h, i) => SY[i] + h / 2)
const MAP_H = SY[6] + SLOT[6] + 6
// 0은 옛 팀 열 자리(안 씀, b.col 과 JOIN 이 1부터라 번호 유지). 팀 열 폭을 네 열에 나눔
const COL = [{ x: 0, w: 0 }, { x: 0, w: 22 }, { x: 26, w: 22 }, { x: 52, w: 22 }, { x: 78, w: 22 }]
const mid = (a: number, b: number) => (a + b) / 2
const Y2 = { deals: mid(CY[0], CY[1]), per: mid(CY[2], CY[3]), labor: mid(CY[4], CY[5]), other: CY[6] }
const Y3 = { cm: mid(Y2.deals, Y2.per), fixed: mid(Y2.labor, Y2.other) }
const Y4 = mid(Y3.cm, Y3.fixed)
type MapBox = { label: string; col: number; cy: number; book?: boolean; basis?: string }
const BOXES: MapBox[] = [
  { label: '신규 고객 첫 계약', col: 1, cy: CY[0], basis: '계약 기준' },
  { label: '재계약', col: 1, cy: CY[1], basis: '계약 기준' },
  { label: '건당 매출', col: 1, cy: CY[2], book: true, basis: '잔금 입금 기준' },
  { label: '공헌이익률', col: 1, cy: CY[3], book: true },
  { label: '인원', col: 1, cy: CY[4], book: true },
  { label: '인당 인건비', col: 1, cy: CY[5], book: true },
  { label: '안건 수', col: 2, cy: Y2.deals, basis: '계약 기준' },
  { label: '안건당 공헌이익', col: 2, cy: Y2.per, book: true, basis: '잔금 입금 기준' },
  { label: '인건비', col: 2, cy: Y2.labor, book: true },
  { label: '기타 고정비', col: 2, cy: Y2.other, book: true },
  { label: '공헌이익', col: 3, cy: Y3.cm, book: true },
  { label: '고정비', col: 3, cy: Y3.fixed, book: true },
  { label: '영업이익', col: 4, cy: Y4, book: true },
  { label: '매출', col: 4, cy: Y2.deals }, // 결과 열 빈 자리(선이 지나가지 않음). 공헌이익 칸 밑 회색 한 줄이던 것을 칸으로(인혁 261218 「매출이랑 목표 왜 제대로 안 보임」)
]
// [부모 열, 부모 높이, 자식 높이 둘, 기호]
const JOIN: [number, number, number, number, string][] = [
  [2, Y2.deals, CY[0], CY[1], '+'], [2, Y2.per, CY[2], CY[3], '×'], [2, Y2.labor, CY[4], CY[5], '×'],
  [3, Y3.cm, Y2.deals, Y2.per, '×'], [3, Y3.fixed, Y2.labor, Y2.other, '+'], [4, Y4, Y3.cm, Y3.fixed, '−'],
]
const none = (r?: Row) => !r || r.value == null || r.value === '원천 칸 신설 전' || r.value === '미상' // null: 정본 전 달의 정본 칸
const PARTIAL = '지급 덜 붙음, 높게 나옴' // partial_cost 칸: 지도 칸과 요약 줄이 같은 문구
// 계약 단위 줄이 있으면 그 값을 큰 숫자로 쓰는 칸(공헌이익 − 고정비 = 영업이익이 지도에서 맞게)
const CB_BOX = ['공헌이익률', '안건당 공헌이익', '공헌이익', '영업이익', '안건 수', '신규 고객 첫 계약', '재계약', '건당 매출', '매출'] // 건당 매출도 같은 계약 집합(설계 261125): 건당 매출 × 공헌이익률 = 안건당 공헌이익. 안건 세 칸도 같은 계약 집합(인혁 261125): 안건 수 × 안건당 공헌이익 = 공헌이익
// 진행 중인 달(인혁 261218): 누적 칸만 경과일 비례 목표(월 목표 × 기준일 ÷ 그 달 일수)와 비교해 색을 칠함. 비율, 건당 칸은 월 목표 그대로(색은 지급 덜 붙음 규칙대로)
const PACE = ['신규 고객 첫 계약', '재계약', '안건 수', '매출', '공헌이익'].map((l) => `${l}(계약 단위)`)
const lit = (pct: number): Row['light'] => (pct >= 100 ? 'green' : pct >= 80 ? 'yellow' : 'red') // brain-weekly light() 와 같은 문턱
// 목표 글자(「n.n건」, 「n.nn억」, 「n,nnn만」) × f. 단위가 다르면 빈 값
const scale = (t: string, f: number) => {
  const m = /^([\d.,]+)(건|억|만)$/.exec(t)
  if (!m) return ''
  const x = parseFloat(m[1].replace(/,/g, '')) * f
  return m[2] === '건' ? `${x.toFixed(1)}건` : m[2] === '억' && x >= 1 ? `${x.toFixed(2)}억` : `${Math.round(m[2] === '억' ? x * 1e4 : x).toLocaleString('ko-KR')}만`
}

type Act = NonNullable<FunnelTrend['actions']>[string][number]
const ACT_URL = 'https://app.notion.com/p/41b01ca3e480814bb72cfb48dd29748e'
const md2 = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`
// 액션 한 줄(지도 배지, 팀별 관리지표 배지 툴팁 공통): [팀, 담당] 제목 (원인, 이행, 완료일) / 내용
const actText = (a: Act) => {
  const tail = [a.cause, a.state, a.due && `완료일 ${md2(a.due)}`].filter(Boolean).join(', ')
  return `[${teamName(a.team) || '팀 미정'}${a.who ? `, ${a.who}` : ''}] ${a.title}${tail ? ` (${tail})` : ''}${a.text ? `\n  ${a.text}` : ''}`
}
// 빨간 칸인데 그 달 액션이 없을 때(고위드식 규칙 261207: 빨강은 방식을 바꾸는 액션을 하나 건다)
const NO_ACT = '빨간 칸은 방식을 바꾸는 액션을 하나 겁니다. 노션 「하이라키 액션」에 이 지표 이름을 「지표 칸」으로 고르고 완료일, 원인(실행 부족 또는 가설 오류)과 함께 적으면 여기 붙습니다(매일 아침 갱신).'
export function ActBadge({ acts, red, align = 'left' }: { acts: Act[]; red?: boolean; align?: 'left' | 'right' }) {
  if (acts.length) return (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded bg-sky-950 px-1.5 text-xs text-sky-200">
      액션 {acts.length}
      <Info align={align} up text={acts.map(actText).join('\n')} />
    </span>
  )
  return red ? (
    <span className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded bg-red-950 px-1.5 text-xs text-red-200">
      액션 없음
      <Info align={align} up text={NO_ACT} />
    </span>
  ) : null
}

// 칸에 닿는 팀 지표(옛 왼쪽 팀 열, 인혁 261218 칩으로): 칩(칸 맨 아래 기준 줄 오른쪽)을 누르면 그 팀 지표 목록이 칩 아래(지도 아래쪽 칸은 위로), 칩에서 오른쪽으로 겹쳐 펼쳐짐(1열은 왼쪽이 지도 끝).
// 값은 넣지 않음(팀 지표 이번 달 값은 팀별 관리지표 탭, 이 지도의 고른 달 값과 섞지 않음). 줄은 그 탭 차트나 표로 가는 링크. name 이 같아 한 번에 하나만 열림
function TeamChips({ cy }: { cy: number }) {
  const teams = TEAM_BOX.filter(([s]) => CY[s] === cy)
  if (!teams.length) return null
  const up = cy > MAP_H / 2
  return (
    <span className="ml-auto flex shrink-0 items-center gap-1">
      {teams.map(([, team, lines]) => (
        <details key={team} name="map-team" className="group/chip relative">
          <summary className={`cursor-pointer list-none rounded border px-1 leading-4 hover:bg-neutral-800 group-open/chip:bg-neutral-800 [&::-webkit-details-marker]:hidden ${tone(team)[0]} ${tone(team)[1]}`}>{team}</summary>
          <div className={`absolute left-0 z-30 w-60 rounded-lg border bg-neutral-900 px-3 py-2 shadow-lg ${up ? 'bottom-full mb-1' : 'top-full mt-1'} ${tone(team)[0]}`}>
            <p className={`border-b border-neutral-700 pb-1 text-xs font-semibold ${tone(team)[1]}`}>{team} 관리지표</p>
            <div className="divide-y divide-neutral-800">
              {lines.map(([name, labels]) => (
                <a key={name} href={teamHref(name, labels)} className="flex min-w-0 items-center gap-1.5 py-[3px] text-xs text-neutral-300 underline-offset-2 hover:text-neutral-50 hover:underline">
                  <span className="h-1 w-1 shrink-0 rounded-full bg-neutral-500" /><span className="truncate">{name}</span>
                </a>
              ))}
            </div>
            <a href={`${TEAMS_URL}#t-lights`} className="mt-1 flex items-center gap-1 border-t border-neutral-700 pt-1 text-xs text-neutral-500 underline-offset-2 hover:text-neutral-200 hover:underline">
              이번 달 값은 팀별 관리지표 탭<ArrowRight aria-hidden className="h-3.5 w-3.5 shrink-0" />
            </a>
          </div>
        </details>
      ))}
    </span>
  )
}

// cmp: 비교 한 줄(고른 달의 전달 값). acts: 그 달 이 칸의 액션(노션 「하이라키 액션」)
// pace: 진행 중인 달 누적 칸의 「m/d까지 기준 n건」(월 목표는 큰 숫자 옆 그대로)
function MapCard({ b, r, cur, cmp, acts = [], foot, tag: tagAs, upto, pace }: { b: MapBox; r?: Row; cur: string; cmp?: string; acts?: Act[]; foot?: React.ReactNode; tag?: string; upto?: boolean; pace?: string }) {
  const h = foot && b.col > 1 ? (b.label === '영업이익' ? 190 : b.label === '공헌이익' ? 176 : 156) : 112 // 1열 칸 「앞 단계」 한 줄은 높이 그대로(슬롯 간격 124px)
  const book = /^(\d+)월, 월간파이낸스 정본/.exec(r?.note ?? '')?.[1]
  const tag = tagAs ?? [b.book ? `${book ?? '-'}월 정본` : `${cur}월 누적`, b.basis].filter(Boolean).join(', ')
  const tip = [r?.define && `정의: ${r.define}`, r?.imply && `함의: ${r.imply}`, r?.note && `기준: ${r.note}`].filter(Boolean).join('\n')
  const right = b.col >= 3 ? 'right' : 'left'
  const pre = !!r && r.value == null // 정본 전 달의 정본 칸: 숫자, 목표 대신 「n월 정본 전」
  const [t, tail] = pre || none(r) ? ['', ''] : goal(r?.target)
  // 진행 중인 달: t 는 경과일 비례 목표라 tail 「(월 28.2)」의 월 목표를 씀. 숫자로 끝나면 t 의 단위(건, 곳)를 붙임
  const mon = /\(월 ([^)]+)\)/.exec(tail)?.[1]
  const monthGoal = mon ? (/\d$/.test(mon) ? mon + t.replace(/^[\d.,]+/, '') : mon) : t
  return (
    // 높이 h 는 최소값: 좁은 폭(1280 창 칸 폭 약 150px)에서 「실제 / 목표」가 두 줄이 되면 칸이 늘어남(고정 높이였을 땐 overflow 줄이 눌려 겹침, 261130).
    // 높이 0 줄(top = cy)에서 세로 가운데 맞춤이라 늘어나도 선이 칸 가운데에 닿음. transform 은 ⓘ 말풍선을 이웃 칸 밑에 가둬 안 씀
    <div style={{ left: `${COL[b.col].x}%`, width: `${COL[b.col].w}%`, top: b.cy }} className="absolute flex h-0 items-center">
    <div style={{ minHeight: h }} className={`flex w-full flex-col justify-center rounded-lg border bg-neutral-900 px-3 py-1.5 ${r?.light === 'red' ? 'border-red-500/70' : r?.light === 'yellow' ? 'border-amber-400/70' : r?.light === 'green' ? 'border-emerald-500/70' : 'border-neutral-700'}`}>
      {/* 칸 이름은 자르지 않음: 배지(액션 없음)와 한 줄에 안 들어가면 배지가 다음 줄로(261215 「기타 ···」) */}
      <p className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs font-medium text-neutral-300">
        <Dot light={r?.light} hollow={plain(r)} />
        <ToChart name={b.label}>{b.label}</ToChart>
        {tip && <Info text={tip} align={right} />}
        <span className="ml-auto shrink-0"><ActBadge acts={acts} red={r?.light === 'red'} align={right} /></span>
      </p>
      {/* 「실제 / 목표」 한 줄, 칸이 좁으면 「/ 목표 …」가 통째로 다음 줄. 목표의 괄호 부분(월 전체 목표, 잠정)은 아래 줄.
          truncate 를 두지 않음: 사이트 공통 main p { text-wrap: pretty } 가 p 의 nowrap 을 풀어 truncate 가 줄바꿈 + 잘림으로 동작했음 */}
      <p className="mt-0.5 text-lg font-semibold tabular-nums leading-snug text-neutral-50">
        {pre ? <span className="text-sm font-normal text-neutral-500">{cur}월 정본 전</span> : none(r) ? <span className="text-sm font-normal text-neutral-500">값 없음</span> : split(r!.value)[0]}
        {t && <>{' '}<Goal t={upto ? monthGoal : t} className="inline-block text-sm" /></>}{/* 띄움은 공백(margin 이면 줄이 넘어갈 때 들여쓰기로 남음). 진행 중인 달도 월 목표를 같은 줄에(인혁 261218) */}
      </p>
      <p className="text-xs text-neutral-500">{t ? (pace ? <>{pace}</> : (upto && mon ? ' ' : tail || ' ')) : pre || (none(r) && r?.target) ? ' ' : '목표 없음(참고 값)'}</p>
      {r?.partial_cost && !none(r) && <p className="text-xs text-neutral-500">{PARTIAL}</p>}
      <p className="text-xs text-neutral-300">{cmp || ' '}</p>
      {/* 기준 줄 오른쪽 끝에 팀 칩(줄을 늘리지 않음: 폭이 모자라면 칩 대신 기준 글자가 잘림, 칩이 줄을 넘기면 칸이 커져 이웃 칸과 겹침). details 가 들어가서 p 대신 div */}
      <div className="flex items-center gap-1 text-xs text-neutral-600">
        <span className="min-w-0 truncate">{pre ? ' ' : tag}</span>
        <TeamChips cy={b.cy} />
      </div>
      {foot}
    </div>
    </div>
  )
}

// 한 달 지도에 쓰는 값: 그 달 보고서 신호등 줄과 그 달 정본 금액 칸
export type MapMonth = { month: string; rows: Row[]; tree: Row[] }

function HierarchyMap({ sel, months, missing, actions, meta }: { sel: MapMonth; months: string[]; missing?: string; actions: Act[]; meta?: FunnelTrend['tree_meta'] }) {
  // 진행 중인 달: 지도 칸(tree)은 누적 칸만 경과일 비례 목표와 비교해 다시 칠하고 나머지는 색을 끔. 보고서 줄(팀 지표)은 이미 경과일 비례라 그대로
  const upto = meta?.[sel.month]?.upto
  const [day, dim] = [upto ? +upto.slice(8) : 0, new Date(+sel.month.slice(0, 4), +sel.month.slice(5), 0).getDate()] // 기준일, 그 달 일수
  const frac = upto ? day / dim : 1
  const paced = (r: Row): Row => ({ ...r, light: PACE.includes(r.label) && r.rate != null && /이상$/.test(r.target) ? lit(r.rate / frac) : null })
  const by = new Map([...sel.rows.map((r) => [r, false] as const), ...sel.tree.map((r) => [r, true] as const)].map(([r, tree]) => [r.label, r.partial_cost ? { ...r, light: null } : upto && tree ? paced(r) : r])) // partial_cost: 지급 덜 붙은 달의 계약 단위 칸도 색 끔
  const mo = (m: string) => `${+m.slice(5)}월`
  const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8)}`
  const paceOf = (label: string) => {
    const r = by.get(label)
    const v = upto && r && PACE.includes(label) && !none(r) ? scale(goal(r.target)[0], frac) : ''
    return v ? `${md(upto!)}까지 기준 ${v}` : undefined
  }
  // 고른 달의 전달 값(brain 이 tree_months 달마다 mtd 로 넣어 줌)
  const cmp = (b: MapBox) => {
    const r = by.get(b.label)
    return r?.mtd ? (b.book ? `전달 ${r.mtd}` : `지난달 같은 기간 ${r.mtd}`) : ''
  }
  const ratio = by.get('고정비 ÷ 공헌이익')
  // 계약 단위(현금 기준의 송금 시차를 뺀 값): 같은 달 계약에 붙은 지급 전부를 원가로
  const [cbOp, cbFr] = [by.get('영업이익(계약 단위)'), by.get('고정비 ÷ 공헌이익(계약 단위)')]
  // 공헌이익 쪽 금액 칸은 전부 계약 단위가 큰 숫자(인혁 261123: 현금 공헌이익 − 고정비가 영업이익과 안 맞아 노이즈), 통장 기준은 영업이익 칸 참고 한 줄
  const real = (b: MapBox) => {
    const cb = by.get(`${b.label}(계약 단위)`) // 계약 단위 줄은 추이 파일 tree. 값이 없어도 현금 줄도 비면 계약 단위 칸으로(「값 없음」)
    return CB_BOX.includes(b.label) && cb && (!none(cb) || none(by.get(b.label))) ? { ...b, label: `${b.label}(계약 단위)`, book: true } : b
  }
  const red = BOXES.filter((b) => by.get(real(b).label)?.light === 'red').map((b) => b.label)
  // 빨간 1열 칸의 앞 단계(261207): 같은 슬롯 팀 상자 줄들의 색. 줄 안 경로가 여럿이면 가장 나쁜 색
  const RANK = { red: 3, yellow: 2, green: 1 } as const
  const EMO = { red: '🔴', yellow: '🟡', green: '🟢' } as const
  const upOf = (b: MapBox) => TEAM_BOX.filter(([s]) => CY[s] === b.cy).flatMap(([, team, lines]) => lines.map(([name, labels]) => {
    const rs = labels.filter(Boolean).map((l) => by.get(l)).filter((r): r is Row => !!r && !none(r))
    const light = rs.reduce<Row['light']>((w, r) => (r.light && (!w || RANK[r.light] > RANK[w]) ? r.light : w), null)
    return { team, name, rs, light }
  })).filter((u) => u.rs.length)
  // 계약 단위 값이 얼마나 익었나(그 달 계약 중 지급이 붙은 계약 수), 리소스 역산 안건 수(인혁 261203).
  // 칸이 보여 주는 지도 줄(매일 갱신)의 목표에서 읽음. 주간 보고서 줄은 그 주 실행 때 값이라 사다리 입력이 바뀌면 칸 목표와 어긋남(261218)
  const link = /계약 (\d+)건 중 지급 연결 (\d+)건/.exec(cbOp?.note ?? '')
  const be = /^([\d.]+)건/.exec(by.get('안건 수(계약 단위)')?.target ?? '')?.[1] ?? /월 ([\d.]+)/.exec(by.get('안건 수')?.target ?? '')?.[1]
  const cbTip = (r: Row) => [r.define && `정의: ${r.define}`, r.note && `기준: ${r.note}`, r.mtd && `전달: ${r.mtd}`].filter(Boolean).join('\n')
  const cur = String(+sel.month.slice(5))
  const right = (c: number) => COL[c].x + COL[c].w
  return (
    <section className="rounded-xl border border-neutral-800 bg-neutral-900">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2 border-b border-neutral-800 px-5 py-3.5">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-neutral-200">
          하이라키 지도
          <Info text={'노션 「코리너스 하이라키 지표 트리」 구조도에 지금 값을 얹은 것. 오른쪽 영업이익에서 빨간 칸을 따라가 칸 맨 아래 줄 오른쪽 팀 칩(누르면 그 칸에 닿는 팀 지표, 이번 달 값은 팀별 관리지표 탭)을 보면 원인이 나옵니다.\n목적\n1. 구성요소 관리: 영업이익에 기여하는 세부 구성요소를 파악하고 측정, 관리, 개선\n2. 팀 목표: 팀 구성원마다 자기 관리지표가 명확하고, 관리지표 달성이 구성요소 개선을 거쳐 영업이익 최대화로 이어짐\n3. 개인 성과: 구성원 각자의 성과를 정량으로 측정, 평가하고 구체적으로 피드백해 개선(조직 안정 뒤 2분기 시작 무렵부터, 12/7 보류)\n안건 칸과 건당 매출, 공헌이익률, 안건당 공헌이익, 공헌이익, 영업이익은 계약일 기준(계약 기준일(계약일자, 없으면 시작일, 없으면 첫 입금일)이 그 달인 계약에 붙은 크리에이터 지급을 송금 전이어도 원가로), 나머지 금액 칸은 월간파이낸스 정본. 모든 칸이 고른 달 한 달 값입니다(진행 중인 달은 기준일까지 누적, 건수와 매출 칸 색은 경과일 비례 목표와 비교). +, ×, − 는 값끼리 계산이 맞습니다. 전달 값과 3개월 평균은 칸의 ⓘ'} />
        </h2>
        <p className="text-sm text-neutral-300">{upto && <>{md(upto)}까지 진도 기준 </>}{red.length ? <>빨간 칸 <span className="text-neutral-50">{red.join(', ')}</span></> : '빨간 칸 없음'}</p>
        <SignalLegend className="sm:ml-auto" />
      </div>
      {/* 월 선택: 재무 탭 공통 y, m 쿼리. tree_months 의 달, 진행 중인 달은 「(m/d까지)」. 그 달 지도와 전달 비교, 그 달 액션 */}
      <div className="flex flex-wrap items-center gap-1.5 border-b border-neutral-800 px-5 py-2.5 text-xs">
        {months.map((m) => (
          <Link key={m} href={`/admin/finance?tab=funnel&y=${m.slice(0, 4)}&m=${+m.slice(5)}`}
            className={`rounded-md px-2.5 py-1 ${m === sel.month ? 'bg-neutral-800 font-semibold text-neutral-50' : 'text-neutral-400 hover:bg-neutral-800/60 hover:text-neutral-200'}`}>{mo(m)}{meta?.[m]?.upto ? ` (${md(meta[m]!.upto!)}까지)` : ''}</Link>
        ))}
        {missing && <span className="ml-2 text-neutral-500">{missing.slice(0, 4)}년 {mo(missing)} 자료가 없어 {mo(sel.month)}을 보여 줍니다</span>}
        {upto && <span className="ml-2 text-neutral-500">{mo(sel.month)}은 {+sel.month.slice(5)}/1~{md(upto)} 진도입니다. 건수, 매출 칸 색은 월 목표 × {day}/{dim}일(경과일 비례)과 비교합니다</span>}
        <a href={ACT_URL} target="_blank" rel="noreferrer" className="ml-auto text-neutral-400 underline-offset-2 hover:text-neutral-200 hover:underline">액션 기록하기(노션)</a>
      </div>
      {/* 칸 위치가 % 라 좁은 화면에서는 칸이 찌그러짐. xl 아래는 데스크톱 폭 그대로 두고 가로 스크롤(데스크톱 전용, 위에 한 줄 안내).
          lg(1024~1279)도 사이드바를 빼면 칸이 좁아 빨간 칸 둘이 붙는 달에 겹쳐서 xl 부터 % 배치(261218) */}
      <p className="px-5 pt-3 text-xs text-neutral-500 xl:hidden">넓은 화면에서 보기</p>
      <div className="px-5 py-4 max-xl:overflow-x-auto">
        <div className="relative max-xl:w-[1200px]" style={{ height: MAP_H }}>
          {([[1, '구성요소'], [4, '결과']] as const).map(([c, t]) => (
            <p key={t} className="absolute top-0 text-xs font-medium text-neutral-500" style={{ left: `${COL[c].x}%` }}>{t}</p>
          ))}
          <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox={`0 0 100 ${MAP_H}`} preserveAspectRatio="none" aria-hidden>
            <g fill="none" stroke="var(--color-neutral-500)" strokeWidth={1.5} vectorEffect="non-scaling-stroke">
              {JOIN.map(([pc, py, a, b], i) => {
                const x0 = right(pc - 1), xm = mid(x0, COL[pc].x)
                return <path key={i} vectorEffect="non-scaling-stroke" d={`M${x0} ${a}H${xm}M${x0} ${b}H${xm}M${xm} ${a}V${b}M${xm} ${py}H${COL[pc].x}`} />
              })}
            </g>
          </svg>
          {JOIN.map(([pc, py, , , op], i) => (
            <span key={i} style={{ left: `${mid(right(pc - 1), COL[pc].x)}%`, top: py }} className="absolute flex h-5 w-5 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border border-neutral-500 bg-neutral-900 text-xs text-neutral-200">{op}</span>
          ))}
          {BOXES.map((b) => (
            <MapCard key={b.label} b={b} r={by.get(real(b).label)} cur={cur} cmp={cmp(real(b))} acts={actions.filter((a) => a.box === b.label)} upto={!!upto} pace={paceOf(real(b).label)}
              tag={real(b) !== b ? `${/^(\d+)월/.exec(by.get(real(b).label)!.note)?.[1] ?? '-'}월 계약일 기준` : undefined}
              foot={b.label === '영업이익' && cbOp && !none(cbOp) ? (
                <div className="mt-1 border-t border-neutral-800 pt-1 text-xs text-neutral-500">
                  {cbFr && !none(cbFr) && <p className="flex items-center gap-1.5"><Dot light={cbFr.light} /><span className="text-neutral-200">{cbFr.value}</span>고정비 ÷ 공헌이익<Info align="right" up text={cbTip(cbFr)} /></p>}
                  {by.get('영업이익') && !none(by.get('영업이익')) && (
                    <p className="mt-1 flex items-center gap-1 border-t border-neutral-800 pt-1">참고: 통장 기준 <span className="text-neutral-200">{split(by.get('영업이익')!.value)[0]}</span>
                      <Info align="right" up text={'크리에이터비를 아직 안 보내서 커 보이는 값(월간파이낸스 정본, 현금 기준). 송금이 입금보다 몇 달 늦게 나가서, 입금이 몰린 달은 좋아 보이고 송금이 몰린 달은 나빠 보입니다.'} />
                    </p>
                  )}
                </div>
              ) : b.label === '공헌이익' && by.get('공헌이익(계약 단위)') && (link || !none(by.get('공헌이익'))) ? (
                <div className="mt-1 border-t border-neutral-800 pt-1 text-xs text-neutral-500">
                  {link && <p className="flex items-center gap-1">지급 연결 <span className="text-neutral-200">{link[2]}/{link[1]}건</span>
                    <Info align="right" up text={'그 달 계약 가운데 크리에이터 지급이 붙은 계약 수.\n읽는 법: 덜 붙었을수록 아직 안 잡힌 원가가 남아 계약일 기준 값이 실제보다 좋게 나옵니다. 지급이 붙은 공급가가 90% 아래인 달은 지도 색을 끕니다.'} />
                  </p>}
                  {!none(by.get('공헌이익')) && <p className="flex items-center gap-1">참고: 통장 기준 <span className="text-neutral-200">{split(by.get('공헌이익')!.value)[0]}</span>
                    <Info align="right" up text={'통장 기준: 그 달 입금 − 그 달 실제로 보낸 크리에이터비(월간파이낸스 정본, 현금 기준).\n읽는 법: 매출은 입금 달, 크리에이터비는 송금 달로 잡혀 위 계약일 기준 값과 달이 어긋나고 달마다 출렁입니다. 손익 판단은 위 계약일 기준 값으로.'} />
                  </p>}
                </div>
              ) : b.label === '안건 수' && be ? (
                <div className="mt-1 border-t border-neutral-800 pt-1 text-xs text-neutral-500">
                  <p className="flex items-center gap-1">매출 바텀업 <span className="text-neutral-200">월 {be}건</span>
                    <Info align="left" up text={'운영 캐파로 소화할 수 있는 한 달 안건 수(목표와 같음).\n계산: 그 달 1일 운영 인원(구성원 DB 기능 「운영」 재직자, 운영 투입일과 운영 종료일 반영) × 1인 30석 = 캐파, 운영 기간마다 비는 월 빈 석 ÷ 계약 금액 구간별 건당 크리에이터 수(「캐파와 담당」 탭 리소스 역산이 최근 실적으로 쓰는 값이라, 이 값이 바뀌면 다음 갱신 때 목표도 바뀜).\n「캐파와 담당」 탭 매출 바텀업 맨 위 「이달 목표」 줄과 같은 값. 그 아래 최근 9개월 실적 기준 계산은 참고라 다를 수 있음.'} />
                  </p>
                </div>
              ) : b.label === '영업이익' && ratio && !none(ratio) ? (
                <div className="mt-1 border-t border-neutral-800 pt-1 text-xs text-neutral-500">
                  <p>기준: 고정비 ÷ 공헌이익</p>
                  <p className="flex items-center gap-1.5"><Dot light={ratio.light} /><span className="text-neutral-200">{ratio.value}</span><Goal t={ratio.target} /></p>
                </div>
              ) : b.col === 1 && by.get(real(b).label)?.light === 'red' && upOf(b).length ? (
                <p className="mt-1 flex items-center gap-1.5 border-t border-neutral-800 pt-1 text-xs text-neutral-500">
                  {/* 라벨은 한 줄 고정, 점이 많아 폭이 모자라면 점 쪽이 줄바꿈(261218 재계약 칸 「앞 / 단계」로 꺾임) */}
                  <span className="shrink-0 whitespace-nowrap">앞 단계</span>
                  <span className="flex min-w-0 flex-wrap items-center gap-1.5">{upOf(b).map((u) => <Dot key={u.team + u.name} light={u.light} hollow={!u.light} />)}
                  <Info align="left" up text={[
                    '이 칸에 닿는 팀 지표(같은 달 마지막 주간 집계). 앞 단계가 빨강, 노랑이면 실행 부족부터, 앞 단계가 초록인데 이 칸이 빨강이면 가설 오류(대상, 방법)부터 봅니다.',
                    ...upOf(b).flatMap((u) => u.rs.map((r) => `${r.light ? EMO[r.light] : '⚪'} ${teamName(u.team)} ${r.label} ${r.value}${r.target ? ` / ${r.target}` : ''}`)),
                  ].join('\n')} /></span>
                </p>
              ) : undefined} />
          ))}
        </div>
      </div>
    </section>
  )
}

const CB_TIMING = '공헌이익은 계약일 기준: 계약 기준일(계약일자, 없으면 시작일, 없으면 첫 입금일)이 그 달인 계약마다 붙은 크리에이터 지급을 송금 시점과 관계없이 모두 원가로 잡음(보류 제외, 통과 매출 제외). 최근 달은 지급이 덜 붙어 실제보다 좋게 나올 수 있음. 주황 선은 그 달까지 3개월을 합쳐 낸 값'

/** 주간 잡이 올린 추이 파일(version 1만). 없거나 못 읽으면 null. 재무 담당자 탭도 이 파일의 deal_owner, people, actions 를 읽음 */
export async function readTrend(): Promise<FunnelTrend | null> {
  const supabase = await createClient()
  const { data, error } = await supabase.storage.from(REPORTS_BUCKET).download(TREND_KEY)
  if (error) console.error('funnel-trend 읽기 실패', error.message)
  try {
    const j = data ? JSON.parse(await data.text()) : null
    return j?.version === 1 ? j : null
  } catch {
    return null
  }
}

// 주간 보고서 파일 목록과 신호등 줄 읽기. 신호등은 가장 최근 보고서에서, 못 읽으면 빈 줄(신호등 없이 차트만)
async function reports() {
  const supabase = await createClient()
  const { data: files, error } = await supabase.storage.from(REPORTS_BUCKET).list('', { limit: 1000, sortBy: { column: 'name', order: 'desc' } })
  let bad = !!error // 목록이나 파일을 못 읽음: 「다음 주간 리포트부터」 대신 읽기 실패로 표시
  const keys = (files ?? []).map((f) => f.name).filter((n) => parseReportKey(n)).sort()
  const read = async (key: string): Promise<Row[]> => {
    try {
      const { data: r, error: e } = await supabase.storage.from(REPORTS_BUCKET).download(key)
      if (e) bad = true
      return r ? ((JSON.parse(await r.text()) as WeeklyReport).funnel?.rows ?? []) : []
    } catch {
      bad = true
      return []
    }
  }
  const memo = new Map<string, Promise<Row[]>>() // 기본 화면은 최신 보고서와 지도 달 보고서가 같은 파일
  const load = (key?: string): Promise<Row[]> => {
    if (!key) return Promise.resolve([])
    if (!memo.has(key)) memo.set(key, read(key))
    return memo.get(key)!
  }
  return { keys, latest: keys.at(-1), load, failed: () => bad }
}

// 월 축 점: 이번 달이 진행 중이면 툴팁 머리에 「(m/d까지)」
// 판관비 계정별 쌓은 막대: 인건비, 기간 합이 큰 세 계정, 나머지는 「그 밖」 한 칸(툴팁도 합친 금액 하나, 인혁 261216)
function sgaChart(items: FunnelTrend['sga_items']) {
  if (!items) return null
  const sum = (v: (number | null)[]) => v.reduce<number>((a, x) => a + (x ?? 0), 0)
  const rest = Object.keys(items).filter((k) => k !== '인건비').sort((a, b) => sum(items[b]) - sum(items[a]))
  const main = [...(items['인건비'] ? ['인건비'] : []), ...rest.slice(0, 3)]
  const etc = rest.slice(3)
  const colors = [C1, C2, COLOR.fix, COLOR.good]
  const series = [
    ...main.map((k, j) => ({ key: `s${j}`, name: k, color: colors[j], kind: 'bar' as const, stack: 's' })),
    ...(etc.length ? [{ key: 'etc', name: `그 밖 ${etc.length}개 계정`, color: C3, kind: 'bar' as const, stack: 's' }] : []),
  ]
  const point = (i: number) => {
    const o = etc.filter((k) => items[k][i])
    return {
      ...Object.fromEntries(main.map((k, j) => [`s${j}`, items[k][i]])),
      etc: main.some((k) => items[k][i] != null) || o.length ? o.reduce((a, k) => a + (items[k][i] ?? 0), 0) : null,
    }
  }
  return { series, point }
}

function ptsOf(t: FunnelTrend) {
  const cur = t.today.slice(0, 7)
  const upto = `${+t.today.slice(5, 7)}/${+t.today.slice(8)}`
  const label = (i: number) => `${+t.months[i].slice(5)}월`
  const closed = new Date(Date.UTC(+t.today.slice(0, 4), +t.today.slice(5, 7), 0)).getUTCDate() === +t.today.slice(8) // 기간 끝이 말일(마감 회차)
  const full = (i: number) => (t.months[i] === cur && !closed ? `${label(i)} (${upto}까지)` : label(i))
  const pts = (f: (i: number) => Omit<TrendPoint, 'label'>) => t.months.map((_, i) => ({ label: label(i), title: full(i), ...f(i) }))
  return { closed, full, pts }
}

// 자금 캘린더 탭 아래 「입금, 송금」 추이(현금 축이라 지표 모니터링의 손익 지도와 분리, 261130)
export async function CashTrend() {
  const t = await readTrend().catch(() => null)
  if (!t) return <p className="rounded-lg border border-red-900 bg-red-950/40 px-4 py-2.5 text-xs text-red-400">추이 파일을 읽지 못해 입금, 송금 추이를 숨겼습니다.</p>
  const { latest, load } = await reports()
  const rows = await load(latest)
  const pick = (...labels: string[]) => labels.flatMap((l) => rows.filter((r) => r.label === l))
  const { pts } = ptsOf(t)
  // 송금 처리율 머리 값은 보고서 줄이 건수라 같은 줄의 건수로 %를 괄호로 붙임(split 이 괄호 안을 큰 값으로). 추이 파일은 매일 다시 올라가 보고서와 시점이 달라 섞지 않음
  const head = pick('기한 내 회수율', '송금 처리율').map((r) => {
    const [, a, k] = (r.label === '송금 처리율' && /^(\d+)\/(\d+)건$/.exec(r.value ?? '')) || []
    return a && +k ? { ...r, value: `${r.value} (${rate(+a, +k)!.toFixed(1)}%)` } : r
  })
  return (
    <Panel title={`입금, 송금 추이${t.months.length ? ` (${+t.months.at(-1)!.slice(5)}월까지)` : ''}`} rows={head} note="기한 내 회수율: 입금 예정일이 그 달인 회차의 공급가 중 예정일까지 들어온 금액. 송금 처리율: 그 달 말일 기준, 고객 전액 입금 뒤 30일 지난 지급(그 앞 90일) 중 송금 완료">
      <TrendChart
        unit="%"
        goal={100}
        series={[
          { key: 'on', name: '기한 내 회수율', color: C1, kind: 'line' },
          { key: 're', name: '송금 처리율', color: C2, kind: 'line' },
        ]}
        data={pts((i) => ({
          on: rate(t.ontime.a[i], t.ontime.k[i]), on_t: `${won2(t.ontime.a[i])} / ${won2(t.ontime.k[i])}`,
          re: rate(t.remit.a[i], t.remit.k[i]), re_t: `${t.remit.a[i]}/${t.remit.k[i]}건`,
        }))}
      />
    </Panel>
  )
}

// view: funnel = 하이라키(경영진, 마감 달), teams = 팀별 관리지표(팀장, 이번 달 진도). 같은 추이 파일과 같은 보고서 줄을 읽고 화면만 나눔
export async function FunnelTrendTab({ y, m, view = 'funnel' }: { y?: string; m?: string; view?: 'funnel' | 'teams' } = {}) {
  const t = await readTrend()
  if (!t) return <p className="rounded-lg border border-red-900 bg-red-950/40 px-4 py-2.5 text-xs text-red-400">지표 파일을 읽지 못했습니다. 잠시 뒤 다시 열어 보십시오.</p>
  const { keys, latest, load, failed } = await reports()
  // 보고서 달이 끝났으면 계약 단위 줄은 매일 다시 계산하는 지도 값으로(지도, 차트 머리, 팀별 표가 같은 값). 진행 중인 달은 보고서 그대로
  const rm = t.today.slice(0, 7)
  const closedTree = ptsOf(t).closed && !t.tree_meta?.[rm]?.upto ? t.tree_months?.[rm] : undefined
  const rows = freshRows(await load(latest), closedTree, latest ? parseReportKey(latest)!.end : undefined)
  // 지도 달: tree_months 의 달(261202부터 정본 전 달과 진행 중인 달도, tree_meta 로 구분). 값은 그 달 정본 + 그 달에 시작한 마지막 주간 보고서(퍼널은 그 주 월요일의 달)
  const lastOf = (mm: string) => keys.filter((k) => parseReportKey(k)!.start.slice(0, 7) === mm).at(-1)
  const months = Object.keys(t.tree_months ?? {}).sort()
  const done = months.filter((mm) => !t.tree_meta?.[mm]?.upto).at(-1) ?? months.at(-1) // 기본은 끝난 달(진행 중인 달은 버튼으로만)
  const want = y && /^\d{4}$/.test(y) && m && /^(?:0?[1-9]|1[0-2])$/.test(m) ? `${y}-${m.padStart(2, '0')}` : done
  const selM = months.includes(want!) ? want! : done
  const mapOf = async (mm: string): Promise<MapMonth> => ({ month: mm, rows: await load(lastOf(mm)), tree: t.tree_months![mm] })
  const map = view === 'funnel' && selM ? { sel: await mapOf(selM), months, missing: want !== selM ? want : undefined, actions: t.actions?.[selM] ?? [], meta: t.tree_meta } : null
  return <FunnelTrendView t={t} rows={rows} map={map} view={view} failed={failed()} period={latest ? parseReportKey(latest)!.title.replace('주간 경영 리포트 ', '') : null} />
}

// 지난주 약속(고위드 「숫자로 일하는 방법」 반영, 261207): 매주 노랑, 빨강 지표마다 팀 과업을 완료일과 함께 적고 다음 주에 이행을 확인.
// 지난주(월~일)에 완료일이 있던 액션 + 그 전 완료일인데 아직 완료, 폐기가 아닌 액션, 그리고 이번 주 완료일 액션. 이행 칸이 비면 「확인 전」
export function Promises({ t }: { t: FunnelTrend }) {
  const all = Object.values(t.actions ?? {}).flat().filter((a) => a.due)
  const day = (d: string, k: number) => new Date(Date.parse(`${d}T00:00:00Z`) + k * 864e5).toISOString().slice(0, 10)
  const today = t.generated_at.slice(0, 10) // t.today 는 보고 주간 끝을 그 달 말일로 자름(월초 주에 지난달 말일), 주 계산은 생성일(KST)로
  const mon = day(today, -((new Date(`${today}T00:00:00Z`).getUTCDay() + 6) % 7)) // 이번 주 월요일
  const lastMon = day(mon, -7), sun = day(mon, 6)
  const open = (a: Act) => a.state !== '완료' && a.state !== '폐기'
  const last = all.filter((a) => (a.due! >= lastMon && a.due! < mon) || (a.due! < lastMon && open(a))).sort((a, b) => a.due!.localeCompare(b.due!))
  const now = all.filter((a) => a.due! >= mon && a.due! <= sun).sort((a, b) => a.due!.localeCompare(b.due!))
  const STATE: Record<string, string> = { 완료: 'text-emerald-300', 미완: 'text-red-300', 폐기: 'text-neutral-500', 진행: 'text-sky-300' }
  const list = (xs: Act[]) => (
    <ul className="divide-y divide-neutral-800">
      {xs.map((a, i) => (
        <li key={i} className="flex flex-wrap items-baseline gap-x-3 gap-y-0.5 py-1.5 text-sm">
          <span className={`w-12 shrink-0 text-xs ${tone(a.team)[1]}`}>{teamName(a.team) || '팀 미정'}</span>
          <span className="text-neutral-100">{a.title}</span>
          <span className="text-xs text-neutral-500">{[a.box, a.cause, `완료일 ${md2(a.due!)}`, a.expect && `${+a.expect.slice(5)}월 지표에 기대`].filter(Boolean).join(', ')}</span>
          <span className={`ml-auto text-xs ${STATE[a.state ?? ''] ?? 'text-amber-300'}`}>{a.state ?? '확인 전'}</span>
        </li>
      ))}
    </ul>
  )
  return (
    <section className="rounded-xl border border-neutral-800 bg-neutral-900">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-neutral-800 px-5 py-3">
        <h2 className="flex items-center gap-1.5 text-sm font-semibold text-neutral-200">
          지난주 약속
          <Info text={'매주 월요일 노랑, 빨강 지표만 보고 팀마다 이번 주 개선 과업 1~2개를 노션 「하이라키 액션」에 적습니다(지표 칸, 완료일, 원인). 다음 주에 「이행」 칸(완료, 미완, 폐기)을 적어 여기서 확인합니다.\n실행 부족: 하기로 한 일을 충분히 못 함 → 실행량을 늘림. 가설 오류: 계획대로 했는데 결과가 안 나옴 → 대상이나 방법을 바꿈.\n지난 주 완료일 약속과, 그 전 완료일인데 아직 완료, 폐기가 아닌 약속을 보여 줍니다.'} />
        </h2>
        <span className="text-xs text-neutral-500">{md2(lastMon)}~{md2(day(mon, -1))}</span>
        <a href={ACT_URL} target="_blank" rel="noreferrer" className="ml-auto text-xs text-neutral-400 underline-offset-2 hover:text-neutral-200 hover:underline">약속 적기(노션)</a>
      </div>
      <div className="px-5 py-2">
        {last.length ? list(last) : <p className="py-1.5 text-sm text-neutral-500">지난주 완료일인 약속이 없습니다. 노랑, 빨강 지표마다 팀 과업을 완료일과 함께 적으면 여기 모입니다.</p>}
        {now.length > 0 && (<>
          <p className="mt-2 text-xs font-medium text-neutral-500">이번 주 ({md2(mon)}~{md2(sun)})</p>
          {list(now)}
        </>)}
      </div>
    </section>
  )
}

// 맨 위 요약 줄(경영진 보고서 폐지 261126, 그 보고서의 결론만 옮김). 지도·팀별 관리지표와 같은 줄에서 값만 꺼내고 새 계산은 하지 않음.
// 팀별 관리지표 맨 위 결론(인혁 261203 「뭘 말하려는지도 모르겠고」): 최신 주간 집계 안건 줄을 경과일 목표 대비 몇 건 모자라나 한 문장으로
function Pace({ rows, upto, closed }: { rows: Row[]; upto?: string; closed?: boolean }) {
  const by = new Map(rows.map((r) => [r.label, r]))
  const n = (x?: string) => parseFloat(/[\d.]+/.exec(x ?? '')?.[0] ?? 'NaN')
  const gap = (r?: Row) => (r && r.value && r.target ? Math.round(n(r.target) - n(r.value)) : NaN)
  const deals = by.get('안건 수'), amt = by.get('재계약 금액')
  if (!deals?.value || !deals.target) return null
  const short = ['신규 고객 첫 계약', '재계약'].map((k) => [k, gap(by.get(k))] as const).filter(([, g]) => g > 0).map(([k, g]) => `${k} ${g}건`)
  const g = gap(deals), goal = deals.target.split(' ')[0]
  const parts = [
    `${upto ? (closed ? `${+upto.slice(5, 7)}월 마감: ` : `${+upto.slice(5, 7)}/${+upto.slice(8)}까지 `) : ''}안건 ${deals.value}, ${closed ? '월' : '경과일'} 목표 ${goal}${g > 0 ? `보다 ${g}건 모자랍니다` : '을 채웠습니다'}${short.length ? `(${short.join(', ')} 부족)` : ''}.`,
    amt?.value && amt.target && `재계약 금액 ${amt.value}은 목표 ${amt.target.split(' ')[0]}${(amt.rate ?? 0) >= 100 ? '을 넘었습니다' : '에 못 미칩니다'}.`,
  ].filter(Boolean)
  return (
    <section className="rounded-xl border border-neutral-800 bg-neutral-900 px-5 py-3.5">
      <p className="flex flex-wrap items-center gap-x-1.5 text-sm text-neutral-200">
        {parts.join(' ')}
        <Info text={'보고 주간(월요일이 속한 달) 누적, 달이 바뀐 첫 주는 지난달 마감 값. 목표는 월 목표를 경과일로 나눈 값. 안건은 계약 기준일의 달로 셉니다(하이라키 탭 안건 수와 같은 기준, 하이라키는 통과 매출을 뺌). 지표별 값은 아래 표'} />
      </p>
    </section>
  )
}

export function FunnelTrendView({ t, rows = [], period = null, map = null, view = 'funnel', failed = false }: { t: FunnelTrend; rows?: Row[]; period?: string | null; map?: React.ComponentProps<typeof HierarchyMap> | null; view?: 'funnel' | 'teams'; failed?: boolean }) {
  const teams = view === 'teams'
  const pick = (...labels: string[]) => labels.flatMap((l) => rows.filter((r) => r.label === l))
  // 하이라키 차트 머리 값은 지도에서 고른 달(261204): 최신 보고서 줄이 그 달 값이면 그대로, 아니면 그 달 tree_months 줄(계약 단위 우선, 차트 선과 같은 기준). 진행 중인 달과 줄 없는 지표는 비움
  const sel = map?.sel
  const selTree = !sel ? t.tree ?? [] : map!.meta?.[sel.month]?.upto ? [] : sel.tree.filter((r) => !none(r))
  const pickSel = (l: string): Row[] => {
    if (!sel) return pick(l)
    const own = pick(l).filter((r) => /^(\d+)월/.exec(r.note ?? '')?.[1] === String(+sel.month.slice(5)))
    const r = selTree.find((x) => x.label === `${l}(계약 단위)`) ?? selTree.find((x) => x.label === l)
    return own.length ? own : r ? [{ ...r, label: l }] : []
  }
  const { closed, full, pts } = ptsOf(t)
  // 목표 점선은 달별 계단(brain goals, 261214 이후), 범례 값은 지도에서 고른 달(없으면 마지막 달) 목표. 옛 파일은 goal 하나
  const gi = sel ? t.months.indexOf(sel.month) : -1
  const goalAt = (goals: (number | null)[] | undefined, one: number) => (goals && gi >= 0 ? goals[gi] ?? one : one)
  const d = t.deals
  const leads = t.leads ? Object.entries(t.leads) : null
  // 건전성 차트 한 장(지도 순서대로 골라 씀)
  const hp = (h: NonNullable<FunnelTrend['health']>[number]) => (
    <Panel key={h.label} id={HEALTH_ID[h.label]} title={h.label} rows={h.label === '매출' ? selTree.filter((r) => r.label === '매출(계약 단위)') : pickSel(h.label)} note={`${h.low ? '낮을수록 좋음' : '높을수록 좋음'}. ${h.label === '인당 매출' ? '월간파이낸스 정본' : h.label === '매출' ? '계약 기준일(계약일자, 없으면 시작일, 없으면 첫 입금일)이 그 달인 계약의 공급가 합, 통과 매출 뺌. 지도 매출 칸과 같은 값' : h.label === '안건당 공헌이익' ? '계약일 기준' : '공헌이익은 계약일 기준, 고정비와 인건비는 정본'}`} info={h.adj && h.label !== '매출' ? `${CB_TIMING}${h.label === '안건당 공헌이익' ? '(건당 값은 3개월 평균)' : ''}` : undefined}>
      <TrendChart
        unit={h.unit}
        goal={(h.unit === '%' ? 100 : 1) * goalAt(h.goals, h.goal)}
        series={[{ key: 'v', name: h.adj ? '그 달' : h.label, color: C1, kind: 'line' }, ...(h.adj ? [{ key: 'a', name: h.unit === '원' ? '3개월 평균' : '3개월 합', color: C2, kind: 'line' as const }] : [])]}
        data={pts((i) => {
          const f = (x: number | null | undefined) => (x == null ? null : h.unit === '%' ? x * 100 : x)
          return { v: f(h.v[i]), a: f(h.adj?.[i]), goal_line: f(h.goals?.[i]) }
        })}
      />
    </Panel>
  )
  const H = (l: string) => t.health?.filter((h) => h.label === l).map(hp)
  const sga = sgaChart(t.sga_items)
  const order = ['고정비 ÷ 공헌이익', '인건비 ÷ 공헌이익', '안건당 공헌이익', '인당 매출']

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <h1 className="flex items-center gap-2 text-xl font-semibold text-neutral-50">
          {teams ? '팀별 관리지표' : '하이라키'}
          <Info text={teams
            ? `주간 잡(brain-weekly)이 신호등과 같은 계산으로 만든 값입니다. 팀별 관리지표와 안건은 보고 주간(월요일이 속한 달) 누적, 달이 바뀐 첫 주는 지난달 마감 값이고 건수 목표는 경과일 비례${period ? `(신호등: ${period} 주간 집계)` : ''}. 마감 달 손익은 하이라키 탭`
            : '주간 잡(brain-weekly)이 신호등과 같은 계산으로 만든 월별 값입니다. 지도와 손익은 마감 달(월간파이낸스 정본이 있는 달) 기준이고, 공헌이익은 계약일 기준. 고정비, 인건비, 인원은 정본(손으로 매달 갱신)이라 정본이 없는 달은 비움. 이번 달 진도는 팀별 관리지표 탭'} />
        </h1>
        {/* 갱신 정보는 다른 탭처럼 흐린 평문 한 줄(261116 감사: 테두리 알약 3개) */}
        <p className="flex flex-wrap gap-x-3 text-xs text-neutral-500 sm:ml-auto">
          {teams && period && <span>신호등: {period} 주간 집계</span>}
          <span>{at(t.generated_at)} 계산{teams && !closed ? `, 이번 달은 ${t.today}까지` : ''}</span>
          <span>매일 아침 갱신(화~일 06:50, 월 07:00)</span>
          {failed && <span className="text-red-400">주간 리포트를 읽지 못해 신호등 값이 비었습니다</span>}
        </p>
      </div>

      {teams && <Pace rows={rows} upto={t.today} closed={closed} />}

      {!teams && map && <HierarchyMap {...map} />}

      {/* 공헌이익률은 옛 보고서에 줄이 없어(261117 전 이름 변동비율) 정본 칸 값으로. 보고서 줄이 있으면 그쪽이 이김 */}
      {teams && <Promises t={t} />}

      {teams && <TeamLights rows={[...(t.tree ?? []), ...rows]} failed={failed} acts={[...new Set([t.today.slice(0, 7), t.generated_at.slice(0, 7)])].flatMap((k) => t.actions?.[k] ?? [])} />}{/* 표 값의 달 + 생성 달(월초 주에 이번 달 완료일 액션도) */}

      {/* 차트는 지도 순서. 하이라키: 결과(고정비 ÷ 공헌이익) → 구성요소(인건비, 안건당 공헌이익, 인당 매출, 기타 고정비). 팀별 관리지표: 안건, 재계약 금액, 리드, 수주율.
          지도 칸을 누르면 해당 차트로(CHART_OF, 다른 탭 차트는 그 탭 주소로). 입금, 송금(현금 축)은 자금 캘린더 탭(CashTrend). lg 부터 한 줄에 두 장(인혁 261130) */}
      <div className="grid gap-4 lg:grid-cols-2">
        {!teams && (t.health ? <>{H(order[0])}{H(order[1])}</> : (
          <p className="col-span-full text-sm text-neutral-500">월간파이낸스 정본 읽기 실패로 건전성 추이가 없습니다.</p>
        ))}
        {teams && <Panel id="c-deals" title="안건 수" href={`/admin/finance?tab=contracts&y=${t.today.slice(0, 4)}&m=${+t.today.slice(5, 7)}&b=contract`} rows={pick('안건 수')} note={`계약 기준일(계약일자, 없으면 시작일, 없으면 첫 입금일)의 달. 목표 ${d.goal}건은 신규 ${+(d.goal - d.repeat_goal).toFixed(1)}건과 재계약 ${d.repeat_goal}건(4~9월 평균 유지 가정)`}>
          <TrendChart
            unit="건"
            goal={goalAt(d.goals, d.goal)}
            series={[
              { key: 'new', name: '신규 고객 첫 계약', color: C1, kind: 'bar', stack: 'd' },
              { key: 'repeat', name: '재계약', color: C2, kind: 'bar', stack: 'd' },
            ]}
            data={pts((i) => ({ new: d.new[i], repeat: d.repeat[i], goal_line: d.goals?.[i] }))}
          />
        </Panel>}
        {teams && d.repeat_amt && (
          <Panel id="c-repeat" title="재계약 금액" rows={pick('재계약 금액', '재계약 금액 배수')} note={`재계약(전에 계약한 법인의 추가 계약)의 공급가 합. 목표 ${eok2(d.repeat_amt_goal ?? 0)}은 4~9월 평균 유지 가정. 배수는 같은 법인 바로 앞 계약 대비`}>
            <TrendChart
              unit="원"
              goal={d.repeat_amt_goal}
              series={[{ key: 'a', name: '재계약 금액', color: C2, kind: 'bar' }]}
              data={pts((i) => ({ a: d.repeat_amt![i], title: `${full(i)} 재계약 ${d.repeat[i]}건${d.repeat_x?.[i] != null ? `, 직전 계약 대비 ${d.repeat_x[i]}배` : ''}` }))}
            />
          </Panel>
        )}
        {!teams && H(order[2])}
        {!teams && H(order[3])}
        {!teams && sga && (
          <Panel id="c-other-fixed" title="판관비 (계정별)" rows={pickSel('기타 고정비')} note="월간파이낸스 정본 「월간손익(계정별)」 탭의 판관비 계정. 인건비는 임원, 직원 급여, 사내 프리랜서, 4대보험 회사분 소계. 인건비와 기간 합이 큰 세 계정 밖은 「그 밖」으로 묶음. 정본 고정비와 범위가 조금 달라 신호등 기타 고정비(정본 고정비 − 인건비)와 합계가 다를 수 있음">
            <TrendChart unit="원" series={sga.series} data={pts(sga.point)} />
          </Panel>
        )}
        {teams && (leads ? (
          <>
            <Panel id="c-leads" title="신규 리드" rows={pick('신규 리드: 아웃바운드 영업', '신규 리드: 크리에이터 경유', '신규 리드: 홈페이지 문의')} note="홈페이지 문의: 사이트 문의가 들어온 회사 수. 아웃바운드 영업, 크리에이터 경유: Lead Status 최초 컨택일이 그 달인 고객사 수(코리너스가 먼저 메일을 보냈으면 아웃바운드 영업, 브랜드가 먼저 보냈으면 크리에이터 경유). 첫 컨택 전 계약이 있던 기존 고객과 리드 자격 제외(무상 제공, 일괄 초대 등)는 뺌. 8월 전은 메일 수집 범위가 좁아 적게 나옴">
              <TrendChart
                unit="곳"
                series={leads.map(([ch], j) => ({ key: `l${j}`, name: ch, color: [C1, C2, C3][j % 3], kind: 'bar' as const }))}
                data={pts((i) => Object.fromEntries(leads.map(([, v], j) => [`l${j}`, (v.new ?? v.n)[i]])))}
              />
            </Panel>
            <Panel id="c-win" title="수주율 (컨택월 코호트)" rows={pick('수주율: 아웃바운드 영업', '수주율: 크리에이터 경유', '수주율: 홈페이지 문의')} note="그 달에 처음 컨택한 고객사(기존 고객과 리드 자격 제외는 뺌) 중 지금까지 확정, 정산 단계이거나 계약이 연결된 곳. 말일이 60일 안 지난 달은 덜 익어 비우고, 오래된 달일수록 시간이 더 지나 높게 나옴">
              <TrendChart
                unit="%"
                series={leads.map(([ch], j) => ({ key: `w${j}`, name: ch, color: [C1, C2, C3][j % 3], kind: 'line' as const }))}
                data={pts((i) => Object.fromEntries(leads.flatMap(([, v], j) => [
                  [`w${j}`, v.ripe[i] ? rate(v.won[i], v.n[i]) : null],
                  [`w${j}_t`, `${v.won[i]}/${v.n[i]}곳`],
                ])))}
              />
            </Panel>
          </>
        ) : (
          <p id="c-leads" className="col-span-full scroll-mt-6 text-sm text-neutral-500"><span id="c-win" />Lead Status 읽기 실패로 영업 추이가 없습니다.</p>
        ))}
        {!teams && t.health?.filter((h) => !order.includes(h.label)).map(hp)}
      </div>
    </div>
  )
}

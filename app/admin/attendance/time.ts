// 근태 표의 시간 계산(화면과 time.check.mjs가 함께 씀). 점검: node app/admin/attendance/time.check.mjs

export type Att = {
  slack_id: string
  member_email: string | null
  workday: string
  first_at: string
  last_at: string
  taps: number
  source: string | null
  fix_first_at: string | null
  fix_last_at: string | null
  fix_by: string | null
  fix_note: string | null
}

const KST = 9 * 3_600_000
const WD = ['일', '월', '화', '수', '목', '금', '토']

/** KST 시각 HH:MM */
export const hm = (iso: string) => new Date(Date.parse(iso) + KST).toISOString().slice(11, 16)
/** KST 날짜 YYYY-MM-DD */
export const kstDate = (iso: string) => new Date(Date.parse(iso) + KST).toISOString().slice(0, 10)
/** '2026-11-05' -> '11/05(목)' */
// 날짜는 어드민 공통 표기(2026-11-16)에 요일만 붙임(261116 감사)
export const dayLabel = (d: string) => `${d}(${WD[new Date(`${d}T12:00:00Z`).getUTCDay()]})`
/** 근무일 기준 이번 달(하루 경계는 KST 05:00, 봇과 같음) */
export const thisMonth = (now = Date.now()) => new Date(now + KST - 5 * 3_600_000).toISOString().slice(0, 7)
export const addMonth = (ym: string, n: number) => {
  const d = new Date(`${ym}-01T00:00:00Z`)
  d.setUTCMonth(d.getUTCMonth() + n)
  return d.toISOString().slice(0, 7)
}

// 미출근 판정 기준. 출퇴근 봇(krns-lambdas/lightsaber-slack)의 값을 옮겨 적은 사본입니다.
// ponytail: 봇 코드 사본이라 봇에서 바뀌면 여기도 손으로 맞춥니다. 자주 바뀌면 봇이 Supabase 표에 쓰고 둘 다 읽게 합니다
/** hr.py HOLIDAYS */
export const HOLIDAYS = new Set(
  `2026-01-01 2026-02-16 2026-02-17 2026-02-18 2026-03-02 2026-05-01 2026-05-05 2026-05-25 2026-06-03 2026-07-17 2026-08-17
2026-09-24 2026-09-25 2026-09-28 2026-10-05 2026-10-09 2026-12-25
2027-01-01 2027-02-08 2027-02-09 2027-03-01 2027-05-03 2027-05-05 2027-05-13 2027-07-19 2027-08-16 2027-09-14 2027-09-15
2027-09-16 2027-10-04 2027-10-11 2027-12-27`.split(/\s+/),
)
/** nfc.py SKIP: 출퇴근 기록 대상이 아닌 슬랙 계정 */
export const SKIP = new Set(['U0B0V3089LY', 'U09MDN55T0A', 'U09JPJAR74H', 'U09N5EQKJ82', 'U0BML0DQ6LS', 'U09HV7MGS4F', 'U09HV7N1UDV', 'U09HV7MD3AT'])
/** nfc.py AUTO8: 빠진 평일을 8시간으로 채우는 사람. 사야카, 리카는 SKIP(찍지 않음)이어도 근태 줄이 있어 휴가 칸에 나와야 함 */
/** 시간 단위 휴가(봇 hr.HOURS): 시간 연차, 시간 보상. 출근하는 날이라 미출근 판정에서 휴가로 치지 않음 */
export const HOURS = new Set(['annual_hour', 'comp_hour'])
export const AUTO8 = new Set(['U0A7ZHM3WAH', 'U09JYMFS64Q', 'U09HV7N1SFR', 'U09HV7MD3AT', 'U09HV7N1UDV'])
/** nfc.py ATT_FROM 기본값: NFC 기록이 출퇴근 정본이 된 날 */
export const ATT_FROM = '2026-11-09'
/** nfc.py LATE: 근무일 이 시각 뒤 첫 탭은 퇴근(출근 기록 없음, 인혁 2026-11-16) */
export const LATE = '16:00'

/** 노션 구성원(결재 조직도) 재직자 */
export type Member = { slack: string; name: string; email: string; joined: string | null; left?: string | null }
/** hr_leave_uses(예약, 사용) */
export type Leave = { member_email: string; type_code: string; start_date: string; end_date: string; days?: number | null; request_id?: number | null }
export type Absent = { slack_id: string; workday: string }

/** 근무일 기준 오늘 YYYY-MM-DD(하루 경계 KST 05:00) */
export const today = (now = Date.now()) => new Date(now + KST - 5 * 3_600_000).toISOString().slice(0, 10)
/** 그날이 끝났는지: 그날 자정(다음 날 00:00 KST)이 지났으면 끝(인혁 2026-11-09, 봇 누락 알림도 자정). 미출근, 퇴근 누락, 달력 색은 끝난 날만 판정 */
export const ended = (day: string, now = Date.now()) => Date.parse(`${day}T00:00:00+09:00`) + 86_400_000 <= now

/** 출근 기록이 아예 없는 날. m 달의 ATT_FROM 이후 평일(공휴일 제외) 중 자정이 지난 날,
 * 재직자(SKIP 제외)가 입사일 이후, 퇴사일(마지막 근무일, 적혀 있으면) 이전인데 기록도 휴가도 없는 날. 시간 연차는 출근하는 날이라 휴가로 치지 않음. 최근 날짜 먼저 */
export function absent(members: Member[], rows: Att[], leaves: Leave[], m: string, now = Date.now()): Absent[] {
  const have = new Set(rows.map((r) => `${r.slack_id} ${r.workday}`))
  const off = leaves.filter((l) => !HOURS.has(l.type_code))
  const out: Absent[] = []
  for (let d = new Date(`${m}-01T00:00:00Z`); d.toISOString().startsWith(m); d.setUTCDate(d.getUTCDate() + 1)) {
    const day = d.toISOString().slice(0, 10)
    if (day < ATT_FROM || !ended(day, now) || d.getUTCDay() % 6 === 0 || HOLIDAYS.has(day)) continue
    for (const p of members) {
      if (SKIP.has(p.slack) || (p.joined && day < p.joined) || (p.left && day > p.left) || have.has(`${p.slack} ${day}`)) continue
      const email = p.email.toLowerCase()
      if (off.some((l) => l.member_email.toLowerCase() === email && l.start_date <= day && day <= l.end_date)) continue
      out.push({ slack_id: p.slack, workday: day })
    }
  }
  return out.reverse()
}

/** 그날 휴가(인혁 2026-11-18 「휴가랑 어떻게 연결되는지」): 시차는 시각 'HH:MM~HH:MM'(신청에 없으면 시간만), 종일 휴가는 종류 이름 */
export type Off = { label: string; minutes: number; from: string | null; to: string | null; full: boolean }

/** 재직자(SKIP 제외, AUTO8 은 포함)의 m 달 휴가 → 「slack 날짜」 → Off. 시차는 하루짜리라 시작일에만, 종일 휴가는 평일(공휴일 제외)마다 8시간.
 * spans: hr_requests id → [from, to], names: 휴가 종류 code → 이름. 같은 날 휴가가 둘이면 합침 */
export function offDays(members: Member[], leaves: Leave[], spans: Record<number, [string, string]>, names: Record<string, string>, m: string): Record<string, Off> {
  const slack = Object.fromEntries(members.filter((p) => !SKIP.has(p.slack) || AUTO8.has(p.slack)).map((p) => [p.email.toLowerCase(), p.slack]))
  const out: Record<string, Off> = {}
  const put = (k: string, o: Off) => {
    const c = out[k]
    out[k] = c ? { label: `${c.label}, ${o.label}`, minutes: c.minutes + o.minutes, from: c.from ?? o.from, to: o.to ?? c.to, full: c.full || o.full } : o
  }
  for (const l of leaves) {
    const s = slack[l.member_email.toLowerCase()]
    if (!s) continue
    if (HOURS.has(l.type_code)) {
      const [from, to] = (l.request_id != null && spans[l.request_id]) || [null, null]
      const minutes = Math.round((l.days ?? 0) * 8 * 60)
      if (l.start_date.startsWith(m)) put(`${s} ${l.start_date}`, { label: `시차 ${from ? `${from}~${to} (${hhmm(minutes)})` : hhmm(minutes)}`, minutes, from, to, full: false })
      continue
    }
    for (let d = new Date(`${l.start_date}T00:00:00Z`); d.toISOString().slice(0, 10) <= l.end_date; d.setUTCDate(d.getUTCDate() + 1)) {
      const day = d.toISOString().slice(0, 10)
      if (day.startsWith(m) && d.getUTCDay() % 6 !== 0 && !HOLIDAYS.has(day)) put(`${s} ${day}`, { label: names[l.type_code] ?? l.type_code, minutes: 480, from: null, to: null, full: true })
    }
  }
  return out
}

/** 휴가와 출퇴근이 겹친 분: 종일 휴가면 머문 시간 전체, 시차면 신청 시각 안에 있던 시간(시각 없는 시차는 0).
 * first, last 는 ISO 라 자정 넘긴 퇴근도 그대로 비교(261118 리뷰: HH:MM 글자 비교는 00:30 퇴근을 놓쳤음) */
export function overlapMin(o: Off, workday: string, first: string, last: string): number {
  const [a, b] = [Date.parse(first), Date.parse(last)]
  if (o.full) return Math.max(0, Math.floor((b - a) / 60_000))
  if (!o.from || !o.to) return 0
  const [f, t] = [Date.parse(`${workday}T${o.from}:00+09:00`), Date.parse(`${workday}T${o.to}:00+09:00`)]
  return Math.max(0, Math.floor((Math.min(b, t) - Math.max(a, f)) / 60_000))
}

/** 근태를 고칠 수 있는 어드민 계정(로그인 메일 → 정정자로 남길 슬랙 ID): 인혁, 건우(인혁 2026-11-09).
 * proxy 가 건우님(exec)에게 근태 페이지만 열어 주고, 저장하는 서버 액션이 다시 확인합니다 */
export const EDITORS: Record<string, string> = { 'leo@koreaners.com': 'U0A7ZHM3WAH', 'john.park@koreaners.com': 'U09JYMFS64Q' }
export const editorOf = (email?: string | null) => (email && Object.hasOwn(EDITORS, email.toLowerCase()) ? EDITORS[email.toLowerCase()] : null)
/** 지우기: 'row' 줄째 지움(ATT_FROM 뒤 탭 0인 줄), 'fix' 정정 칸만 비움(정정이 있는 그 밖의 줄), null 지우기 없음.
 * ATT_FROM 전 닥스웨이브에서 옮긴 줄은 줄째 지우면 원본이 사라져, 정정이 있어도 정정 칸만 비움 */
export const clearable = (r: { workday: string; taps: number; fix_by: string | null }) => (r.taps === 0 && r.workday >= ATT_FROM ? 'row' : r.fix_by ? 'fix' : null)

/** 정정 입력(HH:MM 둘)을 근무일 기준 ISO 로. 하루가 05:00에 바뀌므로 05:00 전 시각은 다음 날. 퇴근이 출근보다 늦어야 함 */
/** 정정 시각은 10분 단위(인혁 261215). 고치지 않고 그대로 둔 지금 값(keep, 찍힌 탭 그대로)은 받음 */
export const on10 = (t: string) => /^\d\d:\d0$/.test(t)
export function fixTimes(workday: string, first: string, last: string, keep: { first?: string; last?: string } = {}) {
  const at = (t: string, k?: string) => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(t)) throw new Error('시각은 HH:MM 으로 넣어 주십시오')
    if (!on10(t) && t !== k) throw new Error('정정 시각은 10분 단위로 넣어 주십시오(예: 18:10)')
    const d = new Date(`${workday}T12:00:00Z`)
    if (t < '05:00') d.setUTCDate(d.getUTCDate() + 1)
    return `${d.toISOString().slice(0, 10)}T${t}:00+09:00`
  }
  const [a, b] = [at(first, keep.first), at(last, keep.last)]
  if (Date.parse(b) <= Date.parse(a)) throw new Error('퇴근이 출근보다 늦어야 합니다(05:00 전 시각은 다음 날로 봅니다)')
  return { first: a, last: b }
}

/** 머문 분에서 휴게를 뺀 근로시간 글. lightsaber-slack nfc.py worked()와 같은 규칙:
 * 5시간 이상 1시간, 4시간 30분 이상 30분, 그 미만은 빼지 않음 */
export const net = (stay: number) => stay - (stay >= 300 ? 60 : stay >= 270 ? 30 : 0)
/** 분 → '8시간 10분' */
export const hhmm = (min: number) => {
  const h = Math.floor(min / 60)
  const m = min % 60
  return h && m ? `${h}시간 ${m}분` : h ? `${h}시간` : `${m}분`
}
export const worked = (stay: number) => hhmm(net(stay))

/** 한 줄의 화면 값: 정정값이 있으면 정정값. 정정 안 된 줄의 첫 탭이 LATE 뒤면 출근 누락(noIn, 바로 표시, 마지막 탭이 퇴근).
 * 아니면 출근과 마지막 기록이 1시간 안일 때 그날 자정 전은 근무 중(open), 지나면 퇴근 누락 */
export function view(r: Att, now = Date.now()): { first: string | null; last: string; missing: boolean; noIn: boolean; open: boolean; worked: string | null; fixed: boolean } {
  if (!r.fix_by && r.taps > 0 && Date.parse(r.first_at) >= Date.parse(`${r.workday}T${LATE}:00+09:00`))
    return { first: null, last: r.last_at, missing: false, noIn: true, open: false, worked: null, fixed: false }
  const first = r.fix_first_at ?? r.first_at
  const last = r.fix_last_at ?? r.last_at
  const stay = Math.floor((Date.parse(last) - Date.parse(first)) / 60_000)
  const short = stay < 60
  const missing = short && ended(r.workday, now)
  return { first, last, missing, noIn: false, open: short && !missing, worked: short ? null : worked(stay), fixed: !!r.fix_by }
}

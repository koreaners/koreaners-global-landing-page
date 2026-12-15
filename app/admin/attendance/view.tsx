import Link from 'next/link'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import { AutoForm } from '../finance/auto-form'
import { COLOR } from '../finance/colors'
import { Card, Info, Table, td, tdl } from '../finance/ui'
import { fixAttendance } from './actions'
import { addMonth, ATT_FROM, clearable, dayLabel, hhmm, hm, kstDate, net, on10, overlapMin, today, view as view0, type Absent, type Att, type Off } from './time'

const WORK_TIP = '출근부터 퇴근까지 머문 시간에서 휴게를 뺀 시간입니다. 머문 시간이 5시간 이상이면 1시간, 4시간 30분 이상이면 30분을 빼고, 그 미만은 빼지 않습니다(슬랙 출퇴근 봇과 같은 계산).'
const STATE_TIP = '미출근과 누락은 그날 자정이 지난 뒤에 판정합니다. 미출근: 출근 기록이 아예 없는 평일입니다(공휴일, 휴가 예약이나 사용 날, 입사 전은 뺌. 시간 연차는 출근하는 날이라 포함). 퇴근 누락: 출근과 마지막 기록이 1시간 안이라 퇴근 기록이 없는 날입니다(자정 전에는 근무 중). 출근 누락: 그날 첫 기록이 16시 뒤라 출근 없이 퇴근만 있는 날입니다(바로 표시). 정정: 고친 날이며(빠진 평일을 자동으로 채운 날 포함. 8시간으로 채우고, 16시 뒤 한 번만 찍힌 날은 그 탭을 퇴근으로 둠), ⓘ에 처음 기록과 정정자가 있습니다. 휴가: 출근 기록 없이 그날 종일 휴가인 줄입니다. 겹침: 휴가 시각 안에 출근해 있던 시간입니다(종일 휴가 날은 머문 시간 전체). 합계에는 근로와 휴가 신청 시간이 둘 다 들어갑니다.'
const OFF_TIP = '그날 휴가입니다. 시차는 신청한 시각(시간 연차), 종일 휴가는 종류입니다. 출근과 퇴근은 사무실이나 근무지에서 찍은 시각이라 휴가 시간을 넣지 않습니다.'
const SUM_TIP = '근로시간(휴게 제외)에 휴가 시간을 더한 값입니다. 시차는 신청 시간, 종일 휴가는 8시간입니다. 휴가가 없는 날은 근로시간과 같고, 근무 중이거나 누락이라 근로시간을 셀 수 없는 날은 휴가 시간만 셉니다.'
const LIST = 'att-list'
const EDIT = 'att-edit'
const ROW = 'att-row'
const inp = 'rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1 text-neutral-200'

// 자금 캘린더와 같은 색. 색은 미출근과 퇴근 누락에만, 정상과 정정은 중립색(261116 감사: 정상 110줄 초록, 정정 36줄 파랑에 퇴근 누락이 묻힘)
const { bad: ALERT, warn: WARN, due: MUTED } = COLOR

/** 줄 상태: 칩 필터와 상태 칸이 함께 씀 */
type St = 'absent' | 'noin' | 'missing' | 'open' | 'fixed' | 'ok' | 'leave'
const ST: [St, string, string][] = [
  ['absent', '미출근', ALERT],
  ['noin', '출근 누락', WARN],
  ['missing', '퇴근 누락', WARN],
  ['open', '근무 중', MUTED],
  ['fixed', '정정', 'var(--color-neutral-500)'],
  ['ok', '정상', 'var(--color-neutral-200)'],
  ['leave', '휴가', 'var(--color-neutral-400)'],
]
const stLabel = (s: St) => ST.find((x) => x[0] === s)!

/** 근무일 다음 날 새벽 시각은 (+1) */
const time = (iso: string, day: string) => `${hm(iso)}${kstDate(iso) > day ? '(+1)' : ''}`

function Legend({ items }: { items: [string, string][] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-400">
      {items.map(([label, color]) => (
        <span key={label} className="flex items-center gap-1.5 whitespace-nowrap">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
          {label}
        </span>
      ))}
    </div>
  )
}

type Edit = { e?: string; err?: string; emails: Record<string, string> }
/** 출근 기록 없이 종일 휴가인 날(미출근에서 빠지는 날) */
type OffRow = { slack_id: string; workday: string; off: true }
type Line = Att | Absent | OffRow

export function AttendanceView({ m, u, d, st, rows, absents, names, fixers = {}, offs = {}, edit, at = Date.now() }: { m: string; u?: string; d?: string; st?: string; rows: Att[]; absents: Absent[] | null; names: Record<string, string>; fixers?: Record<string, string>; offs?: Record<string, Off>; edit?: Edit; at?: number }) {
  // auto8: 봇이 빠진 평일을 8시간 근무로 채운 줄(인혁, 건우, 보람, 사야카, 리카). '시간 연차': 연차 시작을 퇴근으로 채운 줄(봇 nfc.leave_fill)
  const name = (id: string) => (id === 'auto8' ? '자동(8시간)' : names[id] ?? fixers[id] ?? id)
  const view = (r: Att) => view0(r, at)
  const state = (r: Line): St => {
    if ('off' in r) return 'leave'
    if (!('taps' in r)) return 'absent'
    const v = view(r)
    return v.noIn ? 'noin' : v.missing ? 'missing' : v.open ? 'open' : v.fixed ? 'fixed' : 'ok'
  }
  const mine = u ? rows.filter((r) => r.slack_id === u) : rows
  const missed = absents && absents.filter((a) => !u || a.slack_id === u)
  const people = Object.entries(names).sort((a, b) => a[1].localeCompare(b[1], 'ko'))
  const link = (o: { m?: string; d?: string; e?: string; st?: string }, hash = '') =>
    `/admin/attendance?${new URLSearchParams(Object.entries({ m, u, st, ...o }).filter((kv): kv is [string, string] => !!kv[1]))}${hash}`
  const fixTip = (r: Att) =>
    [
      r.taps === 0 ? '처음 기록: 없음(정정이나 자동 채움으로 만든 줄)' : `처음 기록: 출근 ${time(r.first_at, r.workday)}, 퇴근 ${time(r.last_at, r.workday)}`,
      `정정자: ${name(r.fix_by!)}`,
      r.fix_note ? `메모: ${r.fix_note}` : null,
    ]
      .filter(Boolean)
      .join('. ')

  // 달력
  const [y, mo] = m.split('-').map(Number)
  const lead = new Date(Date.UTC(y, mo - 1, 1)).getUTCDay()
  const days = new Date(Date.UTC(y, mo, 0)).getUTCDate()
  const tail = (7 - ((lead + days) % 7)) % 7
  const now = today(at)
  const on = (day: string) => ({ rs: mine.filter((r) => r.workday === day), as: missed && missed.filter((a) => a.workday === day) })
  const offOf = (x: Line) => offs[`${x.slack_id} ${x.workday}`]
  // 종일 휴가 줄: 오늘까지, 기록 줄이 없는 날만(있으면 그 줄의 휴가 칸에 나옴)
  const have = new Set(rows.map((r) => `${r.slack_id} ${r.workday}`))
  const offRows: OffRow[] = Object.entries(offs)
    .filter(([k, o]) => o.full && !have.has(k))
    .map(([k]) => ({ slack_id: k.split(' ')[0], workday: k.split(' ')[1], off: true as const }))
    .filter((x) => x.workday <= now && (!u || x.slack_id === u))
  const all: Line[] = [...mine, ...(missed ?? []), ...offRows]
  const count = (xs: Line[], s: St) => xs.filter((x) => state(x) === s).length

  // 목록: 고른 날(없으면 그 달 전체), 상태 칩. 날짜별로 기록 줄 다음에 미출근 줄(이름순), sort 는 안정 정렬
  const day = d?.startsWith(m) ? d : undefined
  const pool = day ? all.filter((x) => x.workday === day) : all
  const lines = pool
    .filter((x) => !st || state(x) === st)
    .sort((a, b) => ('taps' in a ? 0 : 1) - ('taps' in b ? 0 : 1) || ('taps' in a ? 0 : name(a.slack_id).localeCompare(name(b.slack_id), 'ko')))
    .sort((a, b) => b.workday.localeCompare(a.workday))
  const chip = (on: boolean) => `rounded-full border px-2 py-0.5 ${on ? 'border-neutral-800 bg-neutral-800 text-neutral-100' : 'border-neutral-800 text-neutral-400 hover:text-neutral-200'}`

  // 고치는 줄
  const [es, ed] = edit?.e?.split(':') ?? []
  const target = es && ed ? (rows.find((r) => r.slack_id === es && r.workday === ed) ?? (absents?.some((a) => a.slack_id === es && a.workday === ed) ? null : undefined)) : undefined
  const tv = target ? view(target) : null
  const editLink = (slack: string, wd: string, hash = EDIT) => link({ d: day, e: `${slack}:${wd}` }, `#${hash}`)
  const editing = (x: Line) => edit && target !== undefined && x.slack_id === es && x.workday === ed
  const firstDef = tv ? (tv.first ? hm(tv.first) : '') : '09:00'
  const lastDef = tv && !tv.missing && !tv.open ? hm(tv.last) : '18:00'
  // 모바일 패널과 표 줄 확인 폼이 함께 씀
  const hidden = edit && [['slack_id', es], ['workday', ed], ['email', edit.emails[es] ?? target?.member_email ?? ''], ['m', m], ['u', u ?? ''], ['d', day ?? ''], ['st', st ?? '']].map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)
  const memo = <input type="text" name="note" maxLength={200} defaultValue={target?.fix_note ?? ''} placeholder="메모(예: 외근, 리더기 고장)" className={`${inp} w-full`} />
  const buttons = (
    <div className="flex flex-wrap items-center gap-2">
      <button name="op" value="save" className="rounded-md border border-neutral-600 bg-neutral-800 px-3 py-1 text-neutral-100 hover:bg-neutral-700">저장</button>
      {target && clearable(target) && (
        <button name="op" value="clear" formNoValidate className="rounded-md border border-neutral-800 px-3 py-1 text-neutral-300 hover:bg-neutral-800">
          {clearable(target) === 'row' ? '줄 지우기' : '정정 지우기'}
        </button>
      )}
      <Link href={link({ d: day }, `#${LIST}`)} className="px-2 text-neutral-400 hover:text-neutral-200">취소</Link>
      <span className="text-xs text-neutral-500">10분 단위로 넣습니다. 퇴근이 05:00 전이면 다음 날입니다. {target && clearable(target) === 'row' ? '탭 기록이 없는 줄이라 지우면 미출근으로 돌아갑니다.' : '정정 지우기는 처음 탭 기록으로 되돌립니다.'}</span>
    </div>
  )
  const head = ['날짜', '이름', '휴가', '출근', '퇴근', '근로시간(휴게 제외)', '합계', '탭 수', '상태', ...(edit ? [''] : [])]
  const tips = [undefined, undefined, OFF_TIP, undefined, undefined, WORK_TIP, SUM_TIP, undefined, STATE_TIP]
  /** 휴가 칸, 합계(근로+휴가, 휴가 없는 날도 근로시간으로, 셀 게 없으면 null), 겹침 */
  const offInfo = (x: Line) => {
    const o = offOf(x)
    const v = 'taps' in x ? view(x) : null
    const work = v?.first && v.worked ? net(Math.floor((Date.parse(v.last) - Date.parse(v.first)) / 60_000)) : 0
    const leave = o?.minutes ?? 0
    return { label: o?.label ?? null, work, leave, sum: work + leave ? hhmm(work + leave) : null, clash: o && v?.first && !v.missing && !v.open ? overlapMin(o, x.workday, v.first, v.last) : 0 }
  }
  // 한 사람을 골랐을 때 이 달 합계: 목록 합계 칸을 더한 값(인혁 261119)
  const month = u ? all.reduce((s, x) => ({ work: s.work + offInfo(x).work, leave: s.leave + offInfo(x).leave }), { work: 0, leave: 0 }) : null
  const stCell = (x: Line) => {
    const [s, label, color] = stLabel(state(x))
    return (
      <span className="inline-flex items-center justify-end gap-1.5" style={{ color }}>
        {label}
        {s === 'fixed' && 'taps' in x && <Info text={fixTip(x)} align="right" />}
        {offInfo(x).clash > 0 && <span className="whitespace-nowrap text-neutral-400">겹침 {hhmm(offInfo(x).clash)}</span>}
      </span>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold text-neutral-50">근태</h1>
          <div className="text-xs text-neutral-500">슬랙 출퇴근 봇(NFC) 기록, 노션 구성원 DB 재직자 기준</div>
        </div>
        <AutoForm className="flex flex-wrap items-center gap-2 text-sm" action="/admin/attendance">
          <input type="hidden" name="m" value={m} />
          <select name="u" defaultValue={u ?? ''} className="rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1 text-neutral-200">
            <option value="">전체 인원</option>
            {people.map(([id, n]) => (
              <option key={id} value={id}>{n}</option>
            ))}
          </select>
        </AutoForm>
      </div>

      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            {m > ATT_FROM.slice(0, 7) ? (
              <Link href={link({ m: addMonth(m, -1), st: undefined })} aria-label="이전 달" className="inline-flex h-8 w-8 items-center justify-center rounded-md text-neutral-300 hover:bg-neutral-800 hover:text-neutral-100"><ChevronLeft className="h-4 w-4" aria-hidden /></Link>
            ) : (
              <span className="inline-flex h-8 w-8 items-center justify-center text-neutral-700"><ChevronLeft className="h-4 w-4" aria-hidden /></span>
            )}
            <h2 className="text-base font-semibold text-neutral-100">{y}년 {mo}월</h2>
            <Link href={link({ m: addMonth(m, 1), st: undefined })} aria-label="다음 달" className="inline-flex h-8 w-8 items-center justify-center rounded-md text-neutral-300 hover:bg-neutral-800 hover:text-neutral-100"><ChevronRight className="h-4 w-4" aria-hidden /></Link>
          </div>
          <div className="space-y-1 text-xs">
            <div className="flex flex-wrap items-center gap-x-2">
              <span className="w-8 text-neutral-500">상태</span>
              <Legend items={ST.slice(0, 4).map(([, l, c]) => [l, c])} />
              <Info align="right" text="기록은 NFC 출퇴근을 시작한 2026-11-09부터입니다. 미출근과 퇴근 누락은 평일 중 자정이 지난 날에만 셉니다." />
            </div>
            <p className="text-neutral-500">날짜를 누르면 아래에 그날 목록이 나옵니다</p>
          </div>
        </div>

        {!absents && <p className="rounded-lg border border-amber-900/60 bg-amber-950/30 px-3 py-2 text-xs text-amber-200/90">재직자 명단이나 휴가 기록을 읽지 못해 미출근은 표시하지 않았습니다.</p>}

        <div className={`grid grid-cols-2 gap-3 ${month ? 'xl:grid-cols-5' : 'xl:grid-cols-4'}`}>
          {month && <Card label="이 달 합계" value={hhmm(month.work + month.leave)} note={`근로 ${hhmm(month.work)}, 휴가 ${hhmm(month.leave)}. 오늘까지 목록 합계 칸을 더한 값`} />}
          <Card label="출근 기록" value={`${mine.length - count(mine, 'noin')}건`} note="이 달 출근이 찍힌 날(정정, 자동 채움 포함, 출근 누락 제외)" />
          <Card label="미출근" value={missed ? `${missed.length}건` : '-'} note="자정이 지난 평일 중 기록도 휴가도 없는 날" />
          <Card label="출퇴근 누락" value={`${count(mine, 'missing') + count(mine, 'noin')}건`} note="자정이 지나도 퇴근 기록이 없거나 16시 뒤 첫 기록이라 출근 기록이 없는 날" />
          <Card label="정정" value={`${count(mine, 'fixed')}건`} note="고친 날(자동 8시간 채움 포함)" />
        </div>

        <div className="overflow-hidden rounded-xl border border-neutral-800">
          <div className="grid grid-cols-7 bg-neutral-900 text-center text-xs text-neutral-500">
            {['일', '월', '화', '수', '목', '금', '토'].map((w) => (
              <div key={w} className="py-2">{w}</div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-px border-t border-neutral-800 bg-neutral-800">
            {Array.from({ length: lead }, (_, i) => (
              <div key={`e${i}`} className="bg-neutral-950" />
            ))}
            {Array.from({ length: days }, (_, i) => {
              const date = `${m}-${String(i + 1).padStart(2, '0')}`
              const { rs, as } = on(date)
              const xs: Line[] = [...rs, ...(as ?? [])]
              const ring = date === day ? 'rounded-xl ring-2 ring-inset ring-sky-500' : ''
              return (
                <Link
                  key={date}
                  href={date === day ? link({}, `#${LIST}`) : link({ d: date }, `#${LIST}`)}
                  className={`flex min-h-16 flex-col space-y-1 bg-neutral-900 p-1 text-[11px] sm:min-h-32 sm:space-y-1.5 sm:p-2.5 sm:text-sm hover:bg-neutral-800/70 ${ring}`}
                >
                  <span className={`self-start ${date === now ? 'rounded bg-neutral-100 px-1 font-semibold text-neutral-900' : 'text-neutral-500'}`}>{i + 1}</span>
                  {ST.slice(0, 4).map(([s, label, color]) => {
                    const n = count(xs, s)
                    return n > 0 && <span key={s} className="block leading-snug tabular-nums" style={{ color }}>{label} {n}</span>
                  })}
                  {rs.length > count(rs, 'noin') && <span className="mt-auto block border-t border-neutral-700 pt-1 tabular-nums leading-snug text-neutral-300">출근 {rs.length - count(rs, 'noin')}명</span>}
                </Link>
              )
            })}
            {Array.from({ length: tail }, (_, i) => (
              <div key={`t${i}`} className="bg-neutral-950" />
            ))}
          </div>
        </div>

        <section id={LIST} className="scroll-mt-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="text-sm font-semibold text-neutral-100">
              {day ? dayLabel(day) : `${mo}월 전체`} 출퇴근
              {day && <Link href={link({}, `#${LIST}`)} className="ml-2 text-xs font-normal text-neutral-400 hover:text-neutral-200">월 전체 보기</Link>}
            </h3>
            <span className="text-xs text-neutral-500">{lines.length}건</span>
          </div>
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            <Link href={link({ d: day, st: undefined }, `#${LIST}`)} className={chip(!st)}>상태 전체 {pool.length}</Link>
            {ST.map(([s, label]) => {
              const n = count(pool, s)
              return n > 0 && <Link key={s} href={link({ d: day, st: st === s ? undefined : s }, `#${LIST}`)} className={chip(st === s)}>{label} {n}</Link>
            })}
          </div>

          {edit && target !== undefined && (
            <>
              {/* 모바일: 카드 목록이라 위에 패널로 고침 */}
              <form id={EDIT} action={fixAttendance} className="scroll-mt-4 space-y-3 rounded-xl border border-neutral-800 bg-neutral-900 p-4 text-sm sm:hidden">
                <p className="font-medium text-neutral-100">
                  {name(es)} {dayLabel(ed)} 정정{' '}
                  <span className="font-normal text-neutral-400">{target ? `지금 출근 ${tv!.first ? time(tv!.first, ed) : '없음'}, 퇴근 ${tv!.missing ? '누락' : tv!.open ? '아직 없음' : time(tv!.last, ed)}` : '기록 없음(새 줄을 만듭니다)'}</span>
                </p>
                {edit.err && <p className="text-red-300">{edit.err}</p>}
                {hidden}
                <div className="flex flex-wrap items-end gap-3">
                  <label className="space-y-1">
                    <span className="block text-xs text-neutral-500">출근</span>
                    <input type="time" name="first" required step={!firstDef || on10(firstDef) ? 600 : 60} defaultValue={firstDef} className={inp} />
                  </label>
                  <label className="space-y-1">
                    <span className="block text-xs text-neutral-500">퇴근</span>
                    <input type="time" name="last" required step={!lastDef || on10(lastDef) ? 600 : 60} defaultValue={lastDef} className={inp} />
                  </label>
                  <div className="min-w-48 flex-1">{memo}</div>
                </div>
                {buttons}
              </form>
              {/* 데스크톱: 표 줄의 출근, 퇴근 칸이 입력칸으로 바뀌고 수정 자리가 확인. tr 은 form 을 감쌀 수 없어 입력칸은 form 속성으로 이 폼에 묶임. 메모는 있던 값 그대로 */}
              <form id={`${ROW}-f`} action={fixAttendance} className="hidden">
                {hidden}
                <input type="hidden" name="note" value={target?.fix_note ?? ''} />
              </form>
            </>
          )}

          {lines.length ? (
            <>
              <ul className="divide-y divide-neutral-800 rounded-xl border border-neutral-800 sm:hidden">
                {lines.map((x) => {
                  const v = 'taps' in x ? view(x) : null
                  const oi = offInfo(x)
                  return (
                    <li key={`${x.slack_id}-${x.workday}`} className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm">
                      <div className="min-w-0">
                        <span className="block text-xs tabular-nums text-neutral-500">{dayLabel(x.workday)}</span>
                        <span className="block text-neutral-100">{name(x.slack_id)}</span>
                        {oi.label && <span className="block text-xs tabular-nums text-neutral-400">휴가 {oi.label}</span>}
                        {v && <span className="block text-xs tabular-nums text-neutral-400">출근 {v.first ? time(v.first, x.workday) : '—'} ~ {v.missing || v.open ? '' : time(v.last, x.workday)}{v.worked ? `, ${v.worked}` : ''}</span>}
                        {oi.label && oi.sum && <span className="block text-xs tabular-nums text-neutral-500">합계 {oi.sum}</span>}
                      </div>
                      <div className="shrink-0 text-right text-xs">
                        {stCell(x)}
                        {edit && !('off' in x) && <Link href={editLink(x.slack_id, x.workday)} className="mt-1 block text-neutral-400 hover:text-neutral-100">수정</Link>}
                      </div>
                    </li>
                  )
                })}
              </ul>
              <div className="hidden sm:block">
                <Table head={head} left={3} tips={tips}>
                  {lines.map((x) => {
                    const v = 'taps' in x ? view(x) : null
                    const oi = offInfo(x)
                    const on = editing(x)
                    const f = `${ROW}-f`
                    const tIn = (n: string, val: string, label: string) => (
                      <input form={f} name={n} defaultValue={val} required autoFocus={n === 'first'} pattern={!val || on10(val) ? "([01]\\d|2[0-3]):[0-5]0" : "([01]\\d|2[0-3]):[0-5]\\d"} title="HH:MM(24시간), 10분 단위. 퇴근이 05:00 전이면 다음 날" inputMode="numeric" maxLength={5} aria-label={label} className="w-14 rounded border border-neutral-600 bg-neutral-950 px-1 py-0.5 text-right tabular-nums text-neutral-100" />
                    )
                    return (
                      <tr key={`${x.slack_id}-${x.workday}`} id={on ? ROW : undefined} className={on ? 'scroll-mt-16 bg-neutral-800/60' : undefined}>
                        <td className={`${tdl} whitespace-nowrap tabular-nums`}>
                          <Link href={link({ d: x.workday }, `#${LIST}`)} className="text-neutral-400 hover:text-neutral-100">{dayLabel(x.workday)}</Link>
                        </td>
                        <td className={tdl}>{name(x.slack_id)}</td>
                        <td className={`${tdl} whitespace-nowrap tabular-nums text-neutral-300`}>{oi.label}</td>
                        <td className={td}>{on ? tIn('first', firstDef, '출근') : v?.first ? time(v.first, x.workday) : '—'}</td>
                        <td className={td}>{on ? tIn('last', lastDef, '퇴근') : v && !v.missing && !v.open ? time(v.last, x.workday) : '—'}</td>
                        <td className={td}>{v?.worked ?? '—'}</td>
                        <td className={td}>{oi.sum ?? '—'}</td>
                        <td className={td}>{'taps' in x ? x.taps : 0}</td>
                        <td className={td}>{on && edit?.err ? <span className="text-red-300">{edit.err}</span> : stCell(x)}</td>
                        {edit && (
                          <td className={td}>
                            {'off' in x ? null : on ? (
                              <span className="inline-flex gap-3">
                                <button form={f} name="op" value="save" className="text-sky-300 hover:text-sky-100">확인</button>
                                {target && clearable(target) && (
                                  <button form={f} name="op" value="clear" formNoValidate className="text-neutral-400 hover:text-red-300">
                                    {clearable(target) === 'row' ? '줄 지우기' : '정정 지우기'}
                                  </button>
                                )}
                                <Link href={link({ d: day }, `#${LIST}`)} className="text-neutral-400 hover:text-neutral-100">취소</Link>
                              </span>
                            ) : (
                              <Link href={editLink(x.slack_id, x.workday, ROW)} className="text-neutral-400 hover:text-neutral-100">수정</Link>
                            )}
                          </td>
                        )}
                      </tr>
                    )
                  })}
                </Table>
              </div>
            </>
          ) : (
            <p className="text-sm text-neutral-500">{st ? '이 상태의 줄이 없습니다.' : day ? '이 날짜에 기록이 없습니다.' : '이 달에 기록이 없습니다.'}</p>
          )}
        </section>

        <p className="text-xs text-neutral-500">하루는 05:00에 바뀌고, 미출근과 퇴근 누락은 그날 자정이 지나면 판정합니다. 정정 요청은 #96-근태-휴가에서 상위 조직장을 태그해 받습니다.</p>
      </div>
    </div>
  )
}

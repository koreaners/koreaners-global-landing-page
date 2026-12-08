import { unstable_cache } from 'next/cache'
import { notion } from '@/lib/notion/client'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { absent, addMonth, ATT_FROM, editorOf, HOURS, offDays, SKIP, thisMonth, type Absent, type Att, type Leave, type Member } from './time'
import { AttendanceView } from './view'

// 근태: Supabase hr_attendance(슬랙 출퇴근 봇이 씀, RLS로 service_role만 읽음) 조회 전용 (admin 전체, exec는 근태 편집자만, proxy)
export const dynamic = 'force-dynamic'

const COLS = 'slack_id, member_email, workday, first_at, last_at, taps, source, fix_first_at, fix_last_at, fix_by, fix_note'

async function load(m: string): Promise<Att[]> {
  const sb = createAdminClient()
  const out: Att[] = []
  for (let from = 0; ; from += 1000) {
    const { data, error } = await sb
      .from('hr_attendance')
      .select(COLS)
      .gte('workday', `${m}-01`) // 11/09 전은 닥스웨이브에서 옮긴 기록(source docswave), 미출근 판정은 ATT_FROM 부터
      .lt('workday', `${addMonth(m, 1)}-01`)
      .order('workday', { ascending: false })
      .order('first_at')
      .range(from, from + 999)
    if (error) throw new Error(`근태 기록 조회 실패: ${error.message}`)
    out.push(...((data ?? []) as Att[]))
    if ((data ?? []).length < 1000) return out
  }
}

// 미출근 명단: 노션 「구성원 (결재 조직도)」 재직자(출퇴근 봇 hr.org()와 같은 DB). 휴가: hr_leave_uses 예약, 사용(봇과 같은 상태)
const MEMBER_DS = '73cb2d1b-4a7c-4e36-ba1d-bb5383d0f5b7'
type Prop = { type: string; [k: string]: any }

async function roster(): Promise<Member[]> {
  const text = (p?: Prop) => ((p?.[p.type] ?? []) as { plain_text: string }[]).map((t) => t.plain_text).join('').trim()
  const out: Member[] = []
  let cursor: string | undefined
  do {
    const res = await notion.dataSources.query({
      data_source_id: MEMBER_DS,
      filter: { property: '재직', select: { equals: '재직' } },
      start_cursor: cursor,
      page_size: 100,
    })
    for (const x of res.results as unknown as { properties: Record<string, Prop> }[]) {
      const p = x.properties
      const slack = text(p['슬랙 ID'])
      if (slack) out.push({ slack, name: text(p['이름']), email: p['이메일']?.email ?? '', joined: p['입사일']?.date?.start?.slice(0, 10) ?? null, left: p['퇴사일']?.date?.start?.slice(0, 10) ?? null })
    }
    cursor = res.has_more ? (res.next_cursor ?? undefined) : undefined
  } while (cursor)
  return out
}
// 명단은 날짜, 칩 이동마다 노션을 다시 읽지 않게 10분 캐시(새 입사자는 최대 10분 뒤 반영)
const cachedRoster = unstable_cache(roster, ['attendance-roster'], { revalidate: 600 })

async function leaves(m: string): Promise<Leave[]> {
  const { data, error } = await createAdminClient()
    .from('hr_leave_uses')
    .select('member_email, type_code, start_date, end_date, days, request_id')
    .in('status', ['reserved', 'used'])
    .lt('start_date', `${addMonth(m, 1)}-01`)
    .gte('end_date', `${m}-01`)
  if (error) throw new Error(`휴가 기록 조회 실패: ${error.message}`)
  return (data ?? []) as Leave[]
}

// 시간 연차 신청의 시각(hr_requests.fields from, to). 못 읽으면 시간만 표시
async function spans(ls: Leave[]): Promise<Record<number, [string, string]>> {
  const ids = [...new Set(ls.filter((l) => HOURS.has(l.type_code) && l.request_id != null).map((l) => l.request_id!))]
  if (!ids.length) return {}
  const { data, error } = await createAdminClient().from('hr_requests').select('id, fields').in('id', ids)
  if (error) {
    console.error('[attendance] hour leave spans failed', error.message)
    return {}
  }
  const out: Record<number, [string, string]> = {}
  for (const r of (data ?? []) as { id: number; fields: { from?: string; to?: string } | null }[])
    if (r.fields?.from && r.fields?.to) out[r.id] = [r.fields.from, r.fields.to]
  return out
}

// 휴가 종류 이름(봇 hr.leave_types, 노션 근태 캘린더와 같은 이름). 못 읽으면 code 그대로
async function typeNames(): Promise<Record<string, string>> {
  const { data, error } = await createAdminClient().from('hr_leave_types').select('code, name, grp')
  if (error) {
    console.error('[attendance] leave types failed', error.message)
    return {}
  }
  return Object.fromEntries(((data ?? []) as { code: string; name: string; grp: string | null }[]).map((t) => [t.code, t.grp === '보상 휴가' && t.name !== t.grp ? `보상 휴가(${t.name})` : t.name]))
}

type SlackUser = { id: string; name?: string; real_name?: string; profile?: { display_name?: string; real_name?: string } }

// 이름: 슬랙 표시 이름(슬랙 ID로 users.list, 1시간 캐시). 못 읽으면 회사 메일 앞부분, 그것도 없으면 slack id
async function slackNames(): Promise<Record<string, string>> {
  const token = process.env.SLACK_BOT_TOKEN
  if (!token) return {}
  try {
    const res = await fetch('https://slack.com/api/users.list?limit=500', {
      headers: { Authorization: `Bearer ${token}` },
      next: { revalidate: 3600 },
    })
    const j = (await res.json()) as { ok: boolean; error?: string; members?: SlackUser[] }
    if (!j.ok) {
      console.error(`[attendance] users.list ${j.error}`)
      return {}
    }
    const out: Record<string, string> = {}
    for (const u of j.members ?? []) {
      const n = u.profile?.display_name || u.profile?.real_name || u.real_name || u.name
      if (n) out[u.id] = n
    }
    return out
  } catch (e) {
    console.error('[attendance] users.list failed', e)
    return {}
  }
}

type SP = { m?: string; u?: string; d?: string; st?: string; e?: string; err?: string }
// m: 달(YYYY-MM, 기본 이번 달), u: 사람(slack id), d: 고른 날(그날 목록), st: 상태 칩, e: 고치는 줄(slack id:날짜), err: 정정 입력 오류
export default async function AttendancePage({ searchParams }: { searchParams: Promise<SP> }) {
  const sp = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as SP // 같은 키가 반복된 주소는 Next가 배열로 넘김: 첫 값만
  const m0 = /^\d{4}-(0[1-9]|1[0-2])$/.test(sp.m ?? '') ? sp.m! : thisMonth()
  const m = m0 < ATT_FROM.slice(0, 7) ? ATT_FROM.slice(0, 7) : m0 // 11월 전은 기록이 없어 11월로
  const d = sp.d?.startsWith(m) && /^\d{4}-\d{2}-\d{2}$/.test(sp.d) ? sp.d : undefined
  let rows: Att[]
  try {
    rows = await load(m)
  } catch (e) {
    return (
      <div className="space-y-2 rounded-xl border border-red-900 bg-red-950/40 p-6">
        <h1 className="text-base font-semibold text-red-300">근태 기록을 불러오지 못했습니다</h1>
        <p className="text-sm text-red-200/80">{e instanceof Error ? e.message : String(e)}</p>
      </div>
    )
  }
  // 미출근은 명단이나 휴가를 못 읽으면 빼고(null) 표는 그대로 보여 줌
  const [slack, absents, user] = await Promise.all([
    slackNames(),
    Promise.all([cachedRoster(), leaves(m)]).then(
      ([ms, ls]) => Promise.all([spans(ls), typeNames()]).then(([sx, tn]) => ({ list: absent(ms, rows, ls, m), ms, offs: offDays(ms, ls, sx, tn, m) })),
      (e) => {
        console.error('[attendance] absent failed', e)
        return null
      },
    ),
    createClient().then((c) => c.auth.getUser()).then((r) => r.data.user),
  ])
  // 정정자(fix_by)도 같은 표로 찾음
  const names: Record<string, string> = {}
  for (const r of rows) names[r.slack_id] = slack[r.slack_id] || r.member_email?.split('@')[0] || names[r.slack_id] || r.slack_id
  for (const p of absents?.ms ?? []) if (!SKIP.has(p.slack)) names[p.slack] ??= slack[p.slack] || p.name || p.slack
  if (sp.u) names[sp.u] ??= slack[sp.u] || sp.u
  // 출퇴근을 찍지 않는 정정자는 인원 드롭다운(names)에 넣지 않고 정정자 이름에만
  const fixers = Object.fromEntries(rows.filter((r) => r.fix_by && r.fix_by !== 'auto8' && !names[r.fix_by]).map((r) => [r.fix_by!, slack[r.fix_by!] || r.fix_by!]))
  const missed: Absent[] | null = absents?.list ?? null
  const emails = Object.fromEntries((absents?.ms ?? []).map((p) => [p.slack, p.email]))
  const edit = editorOf(user?.email) ? { e: sp.e, err: sp.err, emails } : undefined
  return <AttendanceView m={m} u={sp.u || undefined} d={d} st={sp.st || undefined} rows={rows} absents={missed} names={names} fixers={fixers} offs={absents?.offs ?? {}} edit={edit} />
}

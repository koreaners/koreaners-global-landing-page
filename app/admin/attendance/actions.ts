'use server'

import { redirect } from 'next/navigation'
import { createAdminClient } from '@/lib/supabase/admin'
import { createClient } from '@/lib/supabase/server'
import { gate } from '@/lib/admin-gate'
import { clearable, editorOf, fixTimes, hm } from './time'

// 근태 정정(인혁, 건우만). 정정 칸(fix_*)에만 쓰고 봇이 쓰는 처음 기록(first_at, last_at)은 두므로 봇 탭과 겹치지 않음.
// 기록이 없는 날(미출근)은 source 'fix', taps 0 줄을 새로 만듦. 지우기: ATT_FROM 뒤 탭이 0인 줄(정정, auto8로 만든 줄)은 줄째 지우고, 그 밖은 정정 칸만 비움(ATT_FROM 전 옮겨 온 원본은 남김). 탭 있는 줄의 정정이 이미 비었으면 그대로 돌아감
export async function fixAttendance(fd: FormData) {
  const {
    data: { user },
  } = await (await createClient()).auth.getUser()
  const by = editorOf(user?.email)
  if (!by) throw new Error('권한 없음')
  if (gate(user?.app_metadata?.role, '/admin/attendance', true)) throw new Error('권한 없음') // 어드민 역할도(proxy가 근태 페이지에 쓰는 판정과 같음: admin, 또는 exec이면서 편집자)
  const s = (k: string) => String(fd.get(k) ?? '').trim()
  const slack = s('slack_id')
  const day = s('workday')
  if (!/^U[A-Z0-9]+$/.test(slack) || !/^\d{4}-\d{2}-\d{2}$/.test(day)) throw new Error('잘못된 요청')
  const back = (o: Record<string, string> = {}) => {
    const p = new URLSearchParams()
    for (const [k, v] of Object.entries({ m: s('m'), u: s('u'), d: s('d'), st: s('st'), ...o })) if (v) p.set(k, v)
    return `/admin/attendance?${p}#att-list`
  }

  const db = createAdminClient()
  const { data: cur, error } = await db.from('hr_attendance').select('id, taps, fix_by, first_at, last_at, fix_first_at, fix_last_at').eq('slack_id', slack).eq('workday', day).maybeSingle()
  // DB 실패는 그 줄 옆에 고정 문구로(원문은 서버 로그에만, 주소에 넣지 않음)
  if (error) { console.error('[attendance] fix failed', error.message); redirect(back({ e: `${slack}:${day}`, err: '저장하지 못했습니다. 잠시 뒤 다시 시도하십시오' })) }

  if (s('op') === 'clear') {
    const how = cur && clearable({ workday: day, taps: cur.taps, fix_by: cur.fix_by })
    if (cur && !how && cur.taps === 0) throw new Error('잘못된 요청') // 화면은 버튼을 숨김, 옮겨 온 원본 줄
    if (cur && how) {
      const q =
        how === 'row'
          ? db.from('hr_attendance').delete().eq('id', cur.id)
          : db.from('hr_attendance').update({ fix_first_at: null, fix_last_at: null, fix_by: null, fix_note: null }).eq('id', cur.id)
      const { error: e } = await q
      if (e) { console.error('[attendance] fix failed', e.message); redirect(back({ e: `${slack}:${day}`, err: '저장하지 못했습니다. 잠시 뒤 다시 시도하십시오' })) }
    }
    redirect(back())
  }

  let t: { first: string; last: string }
  try {
    t = fixTimes(day, s('first'), s('last'), cur ? { first: hm(cur.fix_first_at ?? cur.first_at), last: hm(cur.fix_last_at ?? cur.last_at) } : {})
  } catch (e) {
    redirect(back({ e: `${slack}:${day}`, err: e instanceof Error ? e.message : String(e) }))
  }
  const fix = { fix_first_at: t.first, fix_last_at: t.last, fix_by: by, fix_note: s('note').slice(0, 200) || null, updated_at: new Date().toISOString() }
  const email = s('email')
  const { error: e } = cur
    ? await db.from('hr_attendance').update(fix).eq('id', cur.id)
    : await db.from('hr_attendance').insert({
        slack_id: slack,
        member_email: /^[^@\s]+@[^@\s]+$/.test(email) ? email : null,
        workday: day,
        first_at: t.first,
        last_at: t.last,
        taps: 0,
        source: 'fix',
        ...fix,
      })
  if (e) { console.error('[attendance] fix failed', e.message); redirect(back({ e: `${slack}:${day}`, err: '저장하지 못했습니다. 잠시 뒤 다시 시도하십시오' })) }
  redirect(back())
}

import { after } from 'next/server'
import { createAdminClient } from '@/lib/supabase/admin'
import { REPORTS_BUCKET } from '@/lib/reports'
import type { Band } from '@/lib/finance/model'

// 리소스 역산 입력을 보고서 버킷 ladder.json 으로 내보냄(인혁 261216 「목표 매출 정본 = 리소스 역산」).
// brain 주간 리포트가 읽어 목표 매출과 회사 목표, 그리고 매달 첫 실행의 구간 선을 만든다. 값은 화면 적정 한 벌과 같은 구간 건당 공급가, 건당 크리에이터.
// 응답 뒤에 돌고(after), 값이 바뀔 때만 쓰며, 실패는 로그만 남긴다(화면에는 영향 없음)
const KEY = 'ladder.json'
const SAME = ['price', 'hpd', 'team', 'cap', 'ok', 'from', 'to'] as const

export function publishLadder(bands: Band[], team: number, cap: number, ok: number, from: string, to: string) {
  const body = { price: bands.map((b) => (b.n ? b.supply / b.n : 0)), hpd: bands.map((b) => (b.n ? b.heads / b.n : 0)), team, cap, ok, from, to }
  after(async () => {
    try {
      const s = createAdminClient().storage.from(REPORTS_BUCKET)
      const { data } = await s.download(KEY)
      const prev = data ? JSON.parse(await data.text()) : null
      if (prev && SAME.every((k) => JSON.stringify(prev[k]) === JSON.stringify(body[k]))) return
      const json = JSON.stringify({ ...body, generated_at: new Date().toISOString() })
      const { error } = await s.upload(KEY, new Blob([json], { type: 'application/json' }), { upsert: true, contentType: 'application/json' })
      if (error) console.error(`${KEY} 쓰기 실패: ${error.message}`)
    } catch (e) {
      console.error(`${KEY} 쓰기 실패: ${e instanceof Error ? e.message : e}`)
    }
  })
}

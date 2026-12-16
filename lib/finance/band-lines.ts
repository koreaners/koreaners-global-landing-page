import { createAdminClient } from '@/lib/supabase/admin'
import { REPORTS_BUCKET, type FunnelTrend } from '@/lib/reports'

// 구간 선은 band-lines.json(추이 파일 band_lines 사본, 같은 주간 잡이 올림)에서. 버킷 읽기 정책은 admin, exec 만이라 creator_finance 도 읽게 서버에서 서비스 키로 읽음.
// 서버 컴포넌트에서만 부름: 브라우저로는 렌더한 값만 감
export async function readBandLines(): Promise<FunnelTrend['band_lines'] | null> {
  const { data, error } = await createAdminClient().storage.from(REPORTS_BUCKET).download('band-lines.json')
  if (error) console.error('band-lines 읽기 실패', error.message)
  return data ? (JSON.parse(await data.text()).band_lines ?? null) : null
}

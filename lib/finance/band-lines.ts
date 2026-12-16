import { createAdminClient } from '@/lib/supabase/admin'
import { REPORTS_BUCKET, type FunnelTrend } from '@/lib/reports'
import type { BandInputs } from './model'

// 마진 시뮬레이터(item 121)가 서버 컴포넌트에서만 부름. 브라우저로는 렌더한 값(admin 응답)만 감
const read = async (key: string) => {
  const { data, error } = await createAdminClient().storage.from(REPORTS_BUCKET).download(key)
  if (error) console.error(`${key} 읽기 실패`, error.message)
  return data ? JSON.parse(await data.text()) : null
}
/** 구간 선(band-lines.json, 추이 파일 band_lines 사본) */
export const readBandLines = async (): Promise<FunnelTrend['band_lines'] | null> => (await read('band-lines.json'))?.band_lines ?? null
/** 시뮬레이터 입력 원값(인건비 포함). admin-only/ 는 exec 읽기 정책 밖이라 서비스 키로만 읽힘(supabase/migrations 20261216_admin_reports_admin_only.sql) */
export const readBandInputs = async (): Promise<{ n: number; inputs: BandInputs } | null> => read('admin-only/band-inputs.json')

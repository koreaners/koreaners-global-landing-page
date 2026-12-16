import { readBandInputs, readBandLines } from '@/lib/finance/band-lines'
import { bandSim, simDefaults } from '@/lib/finance/model'
import { adminRole } from '@/lib/supabase/role'
import { MarginSim, type Live } from './sim'

// 마진 시뮬레이터(item 121): 운영 인원, 매출, 고정비를 바꾸면 구간 손익분기, 하한, 목표를 화면에서 바로 다시 계산.
// 어드민 전용: proxy gate 가 exec, creator_finance 를 막고(lib/admin-gate.ts), 여기서도 역할을 다시 봄. 입력 원값(인건비 포함)은 서버가 admin-only/ 에서 서비스 키로 읽어 admin 응답에만 실음
export const dynamic = 'force-dynamic'

export default async function MarginPage() {
  if ((await adminRole()) !== 'admin') return <p className="text-sm text-neutral-400">어드민 전용 화면입니다.</p>
  const [L, B] = await Promise.all([readBandLines().catch(() => null), readBandInputs().catch(() => null)])
  if (!L || !B?.inputs || B.n !== L.n)
    return (
      <div className="space-y-2 rounded-xl border border-amber-900 bg-amber-950/30 p-6">
        <h1 className="text-base font-semibold text-amber-200">시뮬레이터 입력이 아직 없습니다</h1>
        <p className="text-sm text-amber-100/80">주간 리포트가 구간 선과 같은 운영 인원의 입력 파일(admin-only/band-inputs.json)을 올리면 표시됩니다. 주간 리포트가 새 버전으로 한 번 돈 뒤 새로고침하십시오.</p>
      </div>
    )
  const live: Live = { be: L.be, floor: L.floor, goal: L.goal, beAll: L.be_all, small: L.small?.rows.map((r) => r.be) ?? [] }
  // 기본값 대조: 기본 입력으로 다시 계산한 값이 출판된 선과 다르면(식이 brain 과 어긋남) 화면 맨 위에 빨간 줄
  const b = bandSim(B.inputs, simDefaults(B.inputs, L.n))
  const same = (x: unknown, y: unknown) => JSON.stringify(x) === JSON.stringify(y)
  const off = ([['손익분기', b.be, live.be], ['하한', b.floor, live.floor], ['목표', b.goal, live.goal], ['전사 손익분기', b.beAll, live.beAll], ['300만 미만 1인, 다인', b.small.map((s) => s.be), live.small]] as const)
    .filter(([, x, y]) => !same(x, y)).map(([k]) => k)
  return <MarginSim I={B.inputs} n={L.n} live={live} now={L.now} off={off} />
}

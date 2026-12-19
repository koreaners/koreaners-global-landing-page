// 월별 석(인혁 261219 「여유 뿐만이 아니라 석도 있어야할듯 월별로」): 운영 캐파 표의 칸(지금 + ahead_at 주마다)을 달로 묶어 칸 평균.
// 석 = 그 칸에 업로드 전인 크리에이터 수(사람별 load.heads + ahead.soon_heads, 주별은 ahead.at). 사람별로 반올림하지 않고 합만 돌려줌(반올림은 화면에서 한 번).
// 운영 중 / 곧 시작 구분: at 에는 구분이 없어 deal_list 의 곧 시작 안건 중 그 날짜에 걸린 것(brain 규칙: 시작일 없으면 모든 칸, 종료일 없으면 끝없이)을 곧 시작, 나머지를 운영 중으로.
// 곧 시작은 시작일이 기준일 뒤인 안건(또는 시작일 없음)만(인혁 261219 「이미 시작했는데 왜 곧 시작이야」). 운영보드 상태가 섭외 중이어도 시작일이 지났으면 운영 중이고, 그 몫은 stage(섭외 단계)로 따로.
// brain 은 시작일이 지난 곧 시작 안건의 start 를 기준일로 덮으므로(원래 날짜는 안 내려옴) start ≤ 기준일 = 이미 시작
type Deal = { soon?: boolean; heads: number; share: number; start: string; end: string }
export type SeatRow = { load?: { heads: number; deal_list?: Deal[] } | null; ahead?: { at: number[]; soon_heads: number } | null }
export type MonthSeats = { month: string; days: string[]; ops: { run: number; soon: number; stage: number }; rest: number }

/** 운영보드는 곧 시작(섭외 중, 진행 전)인데 시작일이 기준일(ref) 이하라 이미 시작한 안건 */
export const begun = (x: Deal, ref: string) => !!x.soon && !!x.start && x.start <= ref

/** now: 지금 칸 날짜, at: ahead_at, ref: brain 기준일(ahead_at[0] − 7일). deal_list 가 없는 사람이 있으면(옛 파일) 구분을 못 해 null */
export function monthSeats<R extends SeatRow>(rows: R[], now: string, at: string[], ref: string, isOps: (r: R) => boolean): MonthSeats[] | null {
  const rs = rows.filter((r) => r.load && r.ahead)
  if (!at.length || rs.some((r) => !Array.isArray(r.load!.deal_list))) return null
  const days = [now, ...at]
  // 칸 i 의 [운영 중, 곧 시작, 운영 중 안 섭외 단계]. 곧 시작 안건이 그 칸에 걸리는지는 brain 규칙(지금 칸은 전부, 주별은 시작일 ≤ 날짜 ≤ 종료일, 없으면 끝없이)
  const cell = (r: R, i: number): [number, number, number] => {
    let soon = 0, stage = 0
    for (const x of r.load!.deal_list!) {
      if (!x.soon || (i && ((x.start && x.start > days[i]) || (x.end && x.end < days[i])))) continue
      if (begun(x, ref)) stage += x.heads * x.share
      else soon += x.heads * x.share
    }
    return [(i ? r.ahead!.at[i - 1] : r.load!.heads + r.ahead!.soon_heads) - soon, soon, stage]
  }
  const out: MonthSeats[] = []
  days.forEach((d, i) => {
    const m = d.slice(0, 7)
    let o = out.at(-1)
    if (o?.month !== m) out.push((o = { month: m, days: [], ops: { run: 0, soon: 0, stage: 0 }, rest: 0 }))
    o.days.push(d)
    for (const r of rs) {
      const [run, soon, stage] = cell(r, i)
      if (isOps(r)) { o.ops.run += run; o.ops.soon += soon; o.ops.stage += stage } else o.rest += run + soon
    }
  })
  for (const o of out) { const n = o.days.length; o.ops.run /= n; o.ops.soon /= n; o.ops.stage /= n; o.rest /= n }
  return out
}

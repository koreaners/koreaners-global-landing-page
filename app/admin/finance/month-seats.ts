// 월별 석(인혁 261219 「여유 뿐만이 아니라 석도 있어야할듯 월별로」): 운영 캐파 표의 칸(지금 + ahead_at 주마다)을 달로 묶어 칸 평균.
// 석 = 그 칸에 업로드 전인 크리에이터 수(사람별 load.heads + ahead.soon_heads, 주별은 ahead.at). 사람별로 반올림하지 않고 합만 돌려줌(반올림은 화면에서 한 번).
// 운영 중 / 곧 시작 구분: at 에는 구분이 없어 deal_list 의 곧 시작 안건 중 그 날짜에 걸린 것(brain 규칙: 시작일 없으면 모든 칸, 종료일 없으면 끝없이)을 곧 시작, 나머지를 운영 중으로.
// 구분은 오늘 운영보드 상태 기준이라 1월에 진행 중이 될 안건도 오늘 곧 시작이면 곧 시작
type Deal = { soon?: boolean; heads: number; share: number; start: string; end: string }
export type SeatRow = { load?: { heads: number; deal_list?: Deal[] } | null; ahead?: { at: number[]; soon_heads: number } | null }
export type MonthSeats = { month: string; days: string[]; ops: { run: number; soon: number }; rest: number }

/** now: 지금 칸 날짜, at: ahead_at. deal_list 가 없는 사람이 있으면(옛 파일) 구분을 못 해 null */
export function monthSeats<R extends SeatRow>(rows: R[], now: string, at: string[], isOps: (r: R) => boolean): MonthSeats[] | null {
  const rs = rows.filter((r) => r.load && r.ahead)
  if (!at.length || rs.some((r) => !Array.isArray(r.load!.deal_list))) return null
  const days = [now, ...at]
  const soonAt = (r: R, d: string) => r.load!.deal_list!.reduce((a, x) => a + (x.soon && (!x.start || x.start <= d) && (!x.end || x.end >= d) ? x.heads * x.share : 0), 0)
  // 칸 i 의 [운영 중, 곧 시작]
  const cell = (r: R, i: number): [number, number] => {
    if (!i) return [r.load!.heads, r.ahead!.soon_heads]
    const s = soonAt(r, days[i])
    return [r.ahead!.at[i - 1] - s, s]
  }
  const out: MonthSeats[] = []
  days.forEach((d, i) => {
    const m = d.slice(0, 7)
    let o = out.at(-1)
    if (o?.month !== m) out.push((o = { month: m, days: [], ops: { run: 0, soon: 0 }, rest: 0 }))
    o.days.push(d)
    for (const r of rs) {
      const [run, soon] = cell(r, i)
      if (isOps(r)) { o.ops.run += run; o.ops.soon += soon } else o.rest += run + soon
    }
  })
  for (const o of out) { const n = o.days.length; o.ops.run /= n; o.ops.soon /= n; o.rest /= n }
  return out
}

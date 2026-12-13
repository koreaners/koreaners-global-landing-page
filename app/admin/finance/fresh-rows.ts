import type { Row } from './signal-table'

/** 마감한 달의 주간 보고서 줄을 지도(추이 파일 tree_months)와 맞춤. 지도는 매일 다시 계산해 늦게 등록된 계약까지 세지만
 * 보고서는 그 주 집계라, 같은 달 같은 기준인데 지도와 차트 머리, 팀별 표가 서로 다른 안건 수를 보였음.
 * 1. 지도에 「이름(계약 단위)」 줄이 있으면 값, 목표, 달성률, 색, 기준을 지도 값으로 바꿈(설명, 주차 칸은 보고서 그대로).
 *    지급 덜 붙은 칸(partial_cost)은 지도처럼 색을 끔
 * 2. 지도에 없는 줄 가운데 보고서의 옛 안건 수(「/N건」, 「계약 N건」)로 센 줄은 기준 끝에 「m/d 집계」를 붙여 시점을 밝힘
 * tree: 마감한 그 달의 tree_months 줄(진행 중인 달이면 넘기지 않음), end: 보고서 끝 날짜(YYYY-MM-DD) */
export function freshRows(rows: Row[], tree: Row[] | undefined, end: string | undefined): Row[] {
  if (!tree?.length) return rows
  const by = new Map(tree.map((r) => [r.label, r]))
  const n = (r?: Row) => /^(\d+)건/.exec(r?.value ?? '')?.[1]
  const old = n(rows.find((r) => r.label === '안건 수'))
  const now = n(by.get('안건 수(계약 단위)'))
  const stale = old && now && old !== now ? new RegExp(`(/|계약 )${old}건`) : null
  const day = end ? `${+end.slice(5, 7)}/${+end.slice(8, 10)} 집계` : '주간 집계'
  return rows.map((r) => {
    const t = by.get(`${r.label}(계약 단위)`)
    if (t && t.value != null) return { ...r, value: t.value, target: t.target, note: t.note, rate: t.rate, light: t.partial_cost ? null : t.light, partial_cost: t.partial_cost }
    return stale && stale.test(`${r.value} ${r.note}`) ? { ...r, note: r.note ? `${r.note}, ${day}` : day } : r
  })
}

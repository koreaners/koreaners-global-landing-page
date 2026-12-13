import { FIXED_LABEL, FIXED_ROWS, type FixedCat, type FixedKey } from '@/lib/finance/model'
import { Info, Notes, Panel, Table, td, tdl, won, won2 } from './ui'

// 자금 캘린더 고정비(인혁 261213 「인건비 포함하되 분기쳐서」): 닫힌 석 달 실제, 이번 달(실제 + 남은 예정), 다음 석 달 예정. 인건비는 합계만(이름 없음)
type Cell = { actual: number; plan: number }
const tot = (c: Cell) => c.actual + c.plan

export function FixedCosts({ months, cur, rows, end, check, checkMonth }: { months: string[]; cur: string; rows: Map<FixedKey, Cell[]>; end: string | null; check: { cat: FixedCat; actual: number; plan: number }[]; checkMonth: string | null }) {
  const head = months.map((m) => `${+m.slice(5)}월${m < cur ? '' : m === cur ? '(실제 + 예정)' : '(추정)'}`)
  const add = (keys: FixedKey[]) => months.map((_, i) => keys.reduce((a, k) => ({ actual: a.actual + rows.get(k)![i].actual, plan: a.plan + rows.get(k)![i].plan }), { actual: 0, plan: 0 }))
  const cell = (c: Cell, m: string, key: string) => (
    <td key={key} className={td} title={c.plan ? `실제 ${won(c.actual)}, 예정 ${won(c.plan)}` : won(c.actual)} style={m > cur || (m === cur && !c.actual && c.plan) ? { color: 'var(--color-neutral-500)' } : undefined}>
      {tot(c) ? won2(tot(c)) : '-'}
      {m === cur && c.plan > 0 && c.actual > 0 && <span className="block text-[11px] text-neutral-500">예정 {won2(c.plan)}</span>}
    </td>
  )
  const group = (people: boolean, title: string) => {
    const keys = FIXED_ROWS.filter((x) => x.people === people)
    const sub = add(keys.map((x) => x.key))
    return (
      <Table head={[title, ...head]} left={1} foot={<tr><td className={`${tdl} font-semibold`}>{title} 합계</td>{sub.map((c, i) => cell(c, months[i], `s${i}`))}</tr>}>
        {keys.map((x) => (
          <tr key={x.key}>
            <td className={tdl}>{x.label}</td>
            {rows.get(x.key)!.map((c, i) => cell(c, months[i], `${x.key}${i}`))}
          </tr>
        ))}
      </Table>
    )
  }
  const all = add(FIXED_ROWS.map((x) => x.key))
  return (
    <Panel title="고정비" sub="인건비와 그 외 고정비, 은행 원장 실제와 자금 캘린더 예정">
      <div className="space-y-4">
        {group(true, '인건비')}
        {group(false, '그 외 고정비')}
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-neutral-200">
          <span className="font-semibold">고정비 합계</span>
          {all.map((c, i) => <span key={i} className="tabular-nums" style={months[i] > cur ? { color: 'var(--color-neutral-500)' } : undefined} title={won(tot(c))}>{head[i]} {won2(tot(c))}</span>)}
        </div>
        <Notes items={[
          `실제는 은행 원장(${end ? `${+end.slice(5, 7)}/${+end.slice(8, 10)}까지` : '없음'}), 흐린 숫자는 그 뒤 예정입니다. 예정은 자금 캘린더 날짜 칸과 같은 값입니다(정기지출 항목은 결제일과 예상 금액, 나머지는 닫힌 석 달 분류별 월 합계 중앙값, 세금은 작년 같은 달).`,
          '인건비는 합계만 보입니다(급여 한 줄). 지난 달 개인지출 정산은 급여 줄에 함께 나가 급여에 들어 있고, 개인지출 정산 줄은 앞으로 나갈 몫만입니다.',
          '임대료, 정기지출 항목은 정기지출 항목 DB에서 은행으로 내는 항목입니다. 정수기처럼 카드로 내는 항목은 카드 대금에 들어 있습니다. 경영지원 지급 DB의 지난 미송금 행은 13주 현금흐름의 지난 지급에 있습니다.',
        ]} />
        {checkMonth && (
          <details className="text-sm">
            <summary className="cursor-pointer text-neutral-400 hover:text-neutral-200">고정비 추정 맞춰 보기: {+checkMonth.slice(5)}월 실제 대 그 앞 석 달 원장으로 만든 예정 <Info text="예정은 앞 석 달 분류별 월 합계의 중앙값(세금은 작년 같은 달)에 정기지출 항목 예상 금액을 더한 값입니다. 차이가 크면 그 분류는 달마다 흔들린다는 뜻입니다." /></summary>
            <div className="mt-2">
              <Table head={['분류', '실제', '예정', '차이']}>
                {check.map((x) => (
                  <tr key={x.cat}>
                    <td className={tdl}>{FIXED_LABEL[x.cat]}</td>
                    <td className={td} title={won(x.actual)}>{won2(x.actual)}</td>
                    <td className={td} title={won(x.plan)}>{won2(x.plan)}</td>
                    <td className={td}>{x.actual ? `${x.plan >= x.actual ? '+' : '−'}${Math.round((Math.abs(x.plan - x.actual) / x.actual) * 100)}%` : x.plan ? '실제 0' : '-'}</td>
                  </tr>
                ))}
              </Table>
            </div>
          </details>
        )}
      </div>
    </Panel>
  )
}

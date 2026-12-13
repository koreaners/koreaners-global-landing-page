import Link from 'next/link'
import { addMonth, FIXED_LABEL, MAIN_ACCOUNT, type FixedCat, type Outlook, type OutlookDay } from '@/lib/finance/model'
import { TrendChart } from './charts'
import { COLOR } from './colors'
import { eok2, Info, Notes, Panel, Table, td, tdl, won, won2 } from './ui'

// 자금 캘린더 맨 위 13주 현금흐름(설계 볼트 261213-설계-현금흐름-캘린더). 기준점(통장 잔액)이 없으면 오늘을 0으로 둔 순증감만 보이고 기준선 문장은 숨김
const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`
const signed = (n: number) => `${n < 0 ? '−' : n > 0 ? '+' : ''}${eok2(Math.abs(n))}`
const amt = (n: number) => `${n < 0 ? '−' : ''}${eok2(Math.abs(n))}`
const OTHER: FixedCat[] = ['loan', 'overseas', 'opex']

export function CashOutlook({ o, line, end, base, check, checkMonth, receivablesHref, error }: { o: Outlook; line: number | null; end: string | null; base: string | null; check: { cat: FixedCat; actual: number; plan: number }[]; checkMonth: string | null; receivablesHref: string; error?: string | null }) {
  const a = o.anchor
  const last = o.days.at(-1)!
  const weeks = Array.from({ length: Math.ceil(o.days.length / 7) }, (_, i) => o.days.slice(i * 7, i * 7 + 7))
  const sum = (ds: OutlookDay[], f: (d: OutlookDay) => number) => ds.reduce((s, d) => s + f(d), 0)
  const head = a
    ? `지금 잔액 ${amt(o.start)}(${md(a.at)} 원장 기준). 13주 안 최저 ${amt(o.low.krw)}(${md(o.low.date)})${line == null ? '' : o.below ? `, 기준선 아래로 처음 내려가는 날 ${md(o.below)}` : ', 13주 동안 기준선 위'}.`
    : `기준점 없음: 은행 원장에 잔액 칸이 없어 통장 잔액을 모릅니다. 아래 선은 오늘을 0으로 둔 순증감입니다. 13주 안 가장 낮은 순증감은 ${signed(o.low.krw)}(${md(o.low.date)}), 13주 끝은 ${signed(last.plan)}(입금이 하나도 없으면 ${signed(last.floor)}).`
  const name = a ? ['잔액(예정대로)', '잔액(입금 0)'] : ['순증감(예정대로)', '순증감(입금 0)']
  const data = weeks.map((w) => ({ label: md(w[0].date), title: `${md(w[0].date)}~${md(w.at(-1)!.date)} 주중 최저`, plan: Math.min(...w.map((d) => d.plan)), floor: Math.min(...w.map((d) => d.floor)) }))
  return (
    <Panel title="13주 현금흐름" sub={a ? `통장 잔액 기준(${MAIN_ACCOUNT}${a.missing.length ? `, 잔액 없는 계좌 ${a.missing.join(', ')}는 0` : ''})` : '기준점 없음, 오늘 0 기준 순증감'}>
      <div className="space-y-4">
        {error && <p className="rounded-lg border border-red-900 bg-red-950/40 px-4 py-2.5 text-xs text-red-400">은행 원장을 읽지 못해 고정비가 빠졌습니다: {error}</p>}
        <p className="text-sm text-neutral-200">{head}</p>
        <TrendChart data={data} unit="원" goal={a && line != null ? line : undefined} goalName="기준선" series={[{ key: 'plan', name: `${name[0]}, 주중 최저`, color: 'var(--color-neutral-200)', kind: 'line' }, { key: 'floor', name: `${name[1]}, 주중 최저`, color: COLOR.bad, kind: 'line' }]} />
        <Table head={['주', '들어옴', '크리에이터', FIXED_LABEL.payroll, FIXED_LABEL.card, FIXED_LABEL.tax, '그 밖 고정비', `주 끝 ${name[0]}`, `주 끝 ${name[1]}`]} tips={[undefined, '입금 예정(부가세 포함). 예정일 지난 입금, 정산일 임의, 서명 전 계약은 뺌', '지급 예정(실지급액). 예정일 지난 지급은 오늘에', undefined, undefined, '작년 같은 달 원장 기준', `${OTHER.map((c) => FIXED_LABEL[c]).join(', ')}`]}>
          {weeks.map((w) => (
            <tr key={w[0].date}>
              <td className={tdl}>{md(w[0].date)}~{md(w.at(-1)!.date)}</td>
              <td className={td}>{won2(sum(w, (d) => d.in))}</td>
              <td className={td}>{won2(sum(w, (d) => d.out.creator))}</td>
              <td className={td}>{won2(sum(w, (d) => d.out.payroll))}</td>
              <td className={td}>{won2(sum(w, (d) => d.out.card))}</td>
              <td className={td}>{won2(sum(w, (d) => d.out.tax))}</td>
              <td className={td}>{won2(sum(w, (d) => OTHER.reduce((s, c) => s + d.out[c], 0)))}</td>
              <td className={td} style={{ color: w.at(-1)!.plan < (a && line != null ? line : 0) ? COLOR.bad : undefined }}>{a ? amt(w.at(-1)!.plan) : signed(w.at(-1)!.plan)}</td>
              <td className={td} style={{ color: w.at(-1)!.floor < (a && line != null ? line : 0) ? COLOR.bad : undefined }}>{a ? amt(w.at(-1)!.floor) : signed(w.at(-1)!.floor)}</td>
            </tr>
          ))}
        </Table>
        <Notes items={[
          o.lateIn.n > 0 && <Link key="li" href={receivablesHref} className="text-red-400 underline-offset-2 hover:underline">예정일이 지난 입금 {won2(o.lateIn.krw)}, {o.lateIn.n}건은 선에 넣지 않았습니다(미수 탭)</Link>,
          o.lateOut.n > 0 && `예정일이 지난 지급 ${won2(o.lateOut.krw)}, ${o.lateOut.n}건은 오늘 나가는 것으로 넣었습니다.`,
          o.collect.n > 0 && <span key="co" className="text-neutral-600">예정일이 지났지만 고객사 수금 전인 지급 {won2(o.collect.krw)}, {o.collect.n}건은 수금 뒤에 나가므로 선에 넣지 않았습니다.</span>,
          '개인지출 정산은 승인 달 다음 달 10일 급여일에 합계 한 줄로 넣었습니다(급여 칸). 급여 추정(석 달 중앙값)에 지난 개인지출이 이미 섞여 있을 수 있어 보수적인 값입니다.',
          o.skipped.n > 0 && `정산일 임의, 서명 전 입금 ${won2(o.skipped.krw)}, ${o.skipped.n}건은 넣지 않았습니다.`,
          end && `고정비: 은행 원장 마지막 날 ${md(end)}까지는 실제, 그 뒤는 ${base ? `${+addMonth(base, -2).slice(5)}~${+base.slice(5)}월` : '닫힌 석 달'} 원장의 분류별 월 합계 중앙값을 평소 날짜에 둔 추정입니다(세금은 작년 같은 달). 급여는 합계만 보입니다.`,
          !a && '통장 잔액(은행 파일 「예금잔액」 칸)이 들어오면 잔액 선과 기준선으로 바뀝니다.',
        ].filter(Boolean) as React.ReactNode[]} />
        {checkMonth && (
          <details className="text-sm">
            <summary className="cursor-pointer text-neutral-400 hover:text-neutral-200">고정비 추정 맞춰 보기: {+checkMonth.slice(5)}월 실제 대 그 앞 석 달 원장으로 만든 예정 <Info text="예정은 앞 석 달 분류별 월 합계의 중앙값(세금은 작년 같은 달)입니다. 차이가 크면 그 분류는 달마다 흔들린다는 뜻입니다." /></summary>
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

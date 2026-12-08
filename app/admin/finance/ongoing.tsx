import type { FunnelTrend, LoadDeal } from '@/lib/reports'
import { Card, LINK, Notes, Table, td, tdl } from './ui'

// 진행 중 안건 요약(인혁 261130 「현재 진행 중 안건을 한눈에」): 운영보드 「진행 중」, 「진행 전」, 「섭외 중」 안건 한 표.
// 노션을 읽지 않고 주간 잡 추이 파일의 사람별 load.deal_list 를 안건 단위로 합침(공동 담당은 담당 칸에 이름을 모두)
export const ORDER = ['진행 중', '진행 전', '섭외 중']
export type Deal = LoadDeal & { who: string[]; stale: boolean; nodate: boolean }
// 같은 안건: 둘 다 page_id 가 있으면 page_id, 아니면 유니크코드(옛 파일). 빈 키끼리는 맞추지 않음(담당자 탭 Load 와 같은 규칙)
const same = (x: { code: string; page_id?: string }, y: { code: string; page_id?: string }) => (x.page_id && y.page_id ? x.page_id === y.page_id : !!x.code && x.code === y.code)
const rank = (s: string) => (ORDER.includes(s) ? ORDER.indexOf(s) : ORDER.length)

/** 사람별 load.deal_list 를 안건 단위로 합친 목록. 목록이 없는 옛 파일이면 null. 개요 숫자와 이 탭이 같은 함수를 씀 */
export function ongoingDeals(t: FunnelTrend | null): Deal[] | null {
  const rows = t?.people?.rows ?? []
  if (!rows.some((r) => Array.isArray(r.load?.deal_list))) return null
  const by = new Map<string, Deal>()
  for (const r of rows) {
    for (const x of r.load?.deal_list ?? []) {
      const k = x.page_id || x.code || x.name
      const d = by.get(k) ?? { ...x, who: [], stale: false, nodate: false }
      if (!d.who.includes(r.name)) d.who.push(r.name)
      d.stale ||= !!r.ahead?.stale_list.some((y) => same(x, y))
      d.nodate ||= !!r.ahead?.nodate_list?.some((y) => same(x, y))
      by.set(k, d)
    }
  }
  // 기본 순서: 상태(진행 중 → 진행 전 → 섭외 중), 그 안에서 종료일이 가까운 순(없으면 끝)
  return [...by.values()].sort((a, b) => rank(a.status) - rank(b.status) || (a.end || '9').localeCompare(b.end || '9'))
}
// 안건 칸: 노션 행 링크 + 유니크코드(계약 목록 링크). 진행 중 표와 정산 중 표가 같이 씀
const dealCell = (x: { code: string; name: string; page_id?: string }) => (
  <td className={`${tdl} max-w-[26rem]`}>
    {x.page_id ? <a href={`https://www.notion.so/${x.page_id.replace(/-/g, '')}`} target="_blank" rel="noopener noreferrer" className={`block truncate max-sm:max-w-[9rem] ${LINK}`} title={x.name}>{x.name || x.code}</a> : <span className="block truncate max-sm:max-w-[9rem]" title={x.name}>{x.name || x.code}</span>}
    {x.code && <a href={`/admin/finance?tab=contracts&y=all&f=${encodeURIComponent(x.code)}`} className="block truncate text-[11px] text-neutral-500 max-sm:max-w-[9rem] hover:text-neutral-200 hover:underline" title="계약 목록에서 보기">{x.code}</a>}
  </td>
)
export const SETTLE = ['클라이언트 정산 중', '인플루언서 정산 중']
export const dealHeads = (x: Deal) => Math.round(x.heads || 1)
export const needsFix = (x: Deal) => x.stale || x.nodate || x.unknown || !x.heads

export function OngoingTab({ t }: { t: FunnelTrend | null }) {
  if (!t) return <p className="rounded-lg border border-red-900 bg-red-950/40 px-4 py-2.5 text-xs text-red-400">추이 파일을 읽지 못했습니다. 잠시 뒤 다시 열어 보십시오.</p>
  const deals = ongoingDeals(t)
  if (!deals) {
    return <p className="rounded-xl border border-neutral-800 bg-neutral-900 p-6 text-sm text-neutral-400">진행 중 안건 목록이 아직 없습니다. 아침 계산 잡(brain-weekly)이 한 번 돌면 생깁니다.</p>
  }
  const heads = dealHeads
  const statuses = [...ORDER, ...new Set(deals.map((x) => x.status).filter((s) => !ORDER.includes(s)))]
  const fix = deals.filter(needsFix)
  const chip = (s: string, warn: boolean) => <span key={s} className={`whitespace-nowrap rounded px-1 text-[10px] ${warn ? 'bg-amber-950/30 text-amber-300' : 'bg-neutral-800 text-neutral-400'}`}>{s}</span>
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {statuses.map((s) => {
          const xs = deals.filter((x) => x.status === s)
          return xs.length > 0 && <Card key={s} label={s} value={`${xs.length}건`} note={`크리에이터 ${xs.reduce((n, x) => n + heads(x), 0)}명`} />
        })}
        <Card label="확인 필요" value={`${fix.length}건`} note="정리 필요, 시작일 없음, 인원 미상" />
      </div>
      <Table head={['안건', '상태', '담당', '확인', '크리에이터', '시작', '종료']} left={4} tall
        tips={[undefined, undefined, '운영보드 「정:」에 적힌 사람입니다. 비어 있으면 미배정입니다.', '정리 필요: 종료일이 지났거나 시작일과 종료일이 모두 없는데 운영보드 상태가 아직 진행 중인 안건입니다.\n시작일 없음: 시작일이 없는 진행 전, 섭외 중 안건입니다.\n인원 미상: 계약 인원, 확보 인원, 지급 받는 사람 수가 모두 없어 1명으로 센 안건입니다.', '계약 인원, 확보 인원, 지급 받는 사람 수 중 큰 값입니다.', undefined, `운영보드 종료일, 없으면 계약 종료일입니다.\n60일 기준: 계약 종료일은 운영과 무관하게 길게 잡히기도 해서 시작일 + 60일까지만 적은 안건입니다.\n추정: 둘 다 없어 시작일 + ${t?.people?.ahead_est_days ?? 30}일로 추정한 날짜입니다.`]}>
        {deals.map((x) => (
          <tr key={x.page_id || x.code || x.name}>
            {dealCell(x)}
            <td className={`${tdl} whitespace-nowrap`} data-sort={rank(x.status)}>{x.status}</td>
            <td className={`${tdl} whitespace-nowrap`}>{x.who.join(', ')}</td>
            <td className={tdl}>
              <span className="flex flex-wrap gap-1">
                {x.stale && chip('정리 필요', true)}
                {x.nodate && chip('시작일 없음', true)}
                {(x.unknown || !x.heads) && chip('인원 미상', true)}
                {x.capped && chip('60일 기준', false)}
                {x.est && chip('추정', false)}
              </span>
            </td>
            <td className={td} data-sort={heads(x)}>{heads(x)}명</td>
            <td className={td}>{x.start || '-'}</td>
            <td className={td}>{x.end || '-'}</td>
          </tr>
        ))}
      </Table>
      <Notes items={[
        `운영보드 상태가 「진행 중」, 「진행 전」, 「섭외 중」인 안건입니다. 업로드가 끝나 정산 단계로 넘어간 안건은 빠집니다${t?.people?.settle ? '(「정산 중 안건」 보기에 따로 있습니다)' : ''}.`,
        '매일 아침(화~일 06:50, 월 07:00) 다시 계산합니다.',
        '머리글을 누르면 그 칸으로 정렬합니다. 기본은 상태, 그 안에서 종료일이 가까운 순입니다.',
      ]} />
    </div>
  )
}

/** 정산 중 안건 보기(인혁 261201 「정산 중은 따로 셈」): brain people.settle(261202 이후). 진행 중 안건과 따로 세고 리소스 게이지에도 넣지 않음 */
export function SettleTab({ t }: { t: FunnelTrend | null }) {
  if (!t) return <p className="rounded-lg border border-red-900 bg-red-950/40 px-4 py-2.5 text-xs text-red-400">추이 파일을 읽지 못했습니다. 잠시 뒤 다시 열어 보십시오.</p>
  const settle = t?.people?.settle
  if (!settle) {
    return <p className="rounded-xl border border-neutral-800 bg-neutral-900 p-6 text-sm text-neutral-400">정산 중 안건 목록이 아직 없습니다. 아침 계산 잡(brain-weekly)이 한 번 돌면 생깁니다.</p>
  }
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {SETTLE.map((s) => {
          const xs = settle.filter((x) => x.status === s)
          return <Card key={s} label={s} value={`${xs.length}건`} note={s === SETTLE[0] ? '고객 입금 대기' : '크리에이터 송금 남음'} />
        })}
      </div>
      <Table head={['안건', '상태', '담당', '크리에이터', '종료']} left={3} tall
        tips={[undefined, '클라이언트 정산 중: 업로드가 끝났고 고객 입금을 기다리는 안건입니다.\n인플루언서 정산 중: 고객 입금은 끝났고 크리에이터 송금이 남은 안건입니다.', '운영보드 「정:」에 적힌 사람입니다. 비어 있으면 미배정입니다.', '계약 인원, 확보 인원, 지급 받는 사람 수 중 큰 값입니다. 셋 다 없으면 「-」입니다.', '운영보드 종료일, 없으면 계약 종료일입니다. 기본 순서는 오래된 순입니다.']}>
        {settle.map((x) => (
          <tr key={x.page_id || x.code || x.name}>
            {dealCell(x)}
            <td className={`${tdl} whitespace-nowrap`}>{x.status}</td>
            <td className={`${tdl} whitespace-nowrap`}>{x.owners.join(', ')}</td>
            <td className={td} data-sort={x.heads}>{x.heads ? `${Math.round(x.heads)}명` : '-'}</td>
            <td className={td}>{x.end || '-'}</td>
          </tr>
        ))}
      </Table>
      <Notes items={[
        '운영보드 상태가 「클라이언트 정산 중」, 「인플루언서 정산 중」인 안건입니다. 같은 유니크코드 여러 행은 한 번 셉니다.',
        '매일 아침(화~일 06:50, 월 07:00) 다시 계산합니다.',
        '머리글을 누르면 그 칸으로 정렬합니다. 기본은 종료일이 오래된 순입니다.',
      ]} />
    </div>
  )
}

import { Fragment } from 'react'
import Link from 'next/link'
import { ArrowRight, ChevronLeft, ChevronRight } from 'lucide-react'
import { getFinance } from '@/lib/finance/data'
import { refreshFinance } from './actions'
import { RefreshButton } from './refresh-button'
import { AutoForm } from './auto-form'
import { AheadHeatmap, type HeatRow } from './ahead-heatmap'
import { begun, monthSeats } from './month-seats'
import { ReverseTiles } from './reverse-tiles'
import { ReverseLadder, ReverseSteps } from './reverse-steps'
import { BAND_TEXT, BAND_TONE, ladderSets } from './reverse-sets'
import { AutoSort, SortBody, SortHead } from './auto-sort'
import { getRates } from '@/lib/finance/fx'
import { adminRole } from '@/lib/supabase/role'
import { pinnedTab } from '@/lib/admin-gate'
import type { FinanceData } from '@/lib/finance/source'
import { addMonth, cashAnchor, cashOutlook, expenseItems, fixedBase, fixedCheck, fixedItems, fixedTable, recurOpenItems, arrearsItems, ledgerEnd, monthEnd, ROTATE, rotateOf, TARGET_MIX, atMix, bandGaps, resourceBands, reverseCap, supplyKrw, type Band, buildModel, calBlocked, calendarMonth, dailyBalance, HIGH_MARGIN, HIGH_MARGIN_TRIAL, MARGIN_BANDS, confirmedMargin, isFee, isSure, ownerConfirmed, type CostFlag, contractDay, creatorKey, grossPayoutKrw, isDead, netPayoutKrw, ownersOf, cnt, defaultQuarter, quarterLabel, quarters, quarterSheet, quarterTitle, payoutDue, payoutKrw, priorPeriod, type Basis, type Contract, type ContractRow, type ByCur, type CalItem, type Currency, type Model, type Payout, type Rates } from '@/lib/finance/model'
import { CashflowChart, NET_COLOR, type FlowPoint } from './charts'
import { CashOutlook } from './cash-outlook'
import { FixedCosts } from './fixed-costs'
import { igHandle, sentences } from './text'
import { DOT } from './signal-table'
import { CashTrend, FunnelTrendTab, readTrend } from './funnel-trend'
import { dealHeads, needsFix, ongoingDeals, OngoingTab, ORDER, SETTLE, SettleTab, type Deal } from './ongoing'
import type { FunnelTrend, LoadDeal, SettleDeal } from '@/lib/reports'
import { COLOR, LOAD_OK, loadOk, loadTone } from './colors'
import { publishLadder } from './ladder-file'
import { at as stamp, Card, CUR_NAME, eok, eok2, Fetched, CURS, hit, Info, LINK, Money, Notes, orig, Panel, SearchBox, sortRows, Table, td, tdl, Tile, won, won2 } from './ui'

// 관리자 대시보드: 노션 Contract DB, 지급내역 DB 기준 매출, 정산, 마진 (설계: 볼트 work/261010-설계-관리자대시보드)
export const dynamic = 'force-dynamic'
export const maxDuration = 60

const TABS = [
  ['summary', '개요'],
  ['ongoing', '안건'], // 안건 탭의 「진행 중 안건」 보기(메뉴는 안건 하나, 인혁 261130)
  ['calendar', '자금 캘린더'],
  ['contracts', '안건'],
  ['creators', '크리에이터'],
  ['owners', '캐파와 담당'], // 운영 캐파, 매출 바텀업, 담당자별 계약(인혁 261130 이름 변경, 키 유지)
  ['basis', '기준'],
  ['funnel', '하이라키'], // 경영진용 마감 달 지도(구 지표 모니터링, 키 유지)
  ['teams', '팀별 관리지표'], // 팀장용 이번 달 진도(261130 분리)
  ['receivables', '미수'], // 메뉴에는 receivables 역할에게만 보임(layout-client.tsx)
] as const
type Tab = (typeof TABS)[number][0]

const pct = (r: number | null | undefined) => (r == null ? '-' : `${(r * 100).toFixed(1)}%`)

type Search = { tab?: string; y?: string; m?: string; sel?: string; b?: string; d?: string; f?: string; s?: string; o?: string; k?: string; st?: string; qt?: string } // o: 안건 탭을 담당자 한 명으로 거름, k/st: 캘린더 표 구분(in/out)과 상태(kind.state) 필터, qt: 담당자 탭 분기(2026-Q4)

export default async function FinancePage({ searchParams }: { searchParams: Promise<Search> }) {
  const sp = Object.fromEntries(Object.entries(await searchParams).map(([k, v]) => [k, Array.isArray(v) ? v[0] : v])) as Search // 같은 키가 반복된 주소(?s=a&s=b)는 Next가 배열로 넘김: 첫 값만
  // 탭 고정 역할(lib/admin-gate.ts PINNED: 미수, 크리에이터)은 주소의 tab 값과 무관하게 그 탭만 본다. proxy는 경로만 막으므로 탭은 여기서 고정
  const only = pinnedTab(await adminRole()) as Tab | null
  const tab: Tab = only ?? ((TABS.find(([k]) => k === sp.tab)?.[0] ?? 'summary') as Tab)
  if (tab === 'funnel' || tab === 'teams') return <FunnelTrendTab y={sp.y} m={sp.m} view={tab} /> // 노션을 읽지 않고 주간 잡이 올린 파일만
  // 기본 연도도 한국 시간 오늘에서(서버는 UTC라 새해 첫날 0~9시에 전년으로 열리던 문제, 261113 감사)
  const today = new Date(Date.now() + 9 * 3_600_000).toISOString().slice(0, 10) // KST
  const thisYear = Number(today.slice(0, 4))
  const yn = Number(sp.y)
  const year = sp.y === 'all' ? null : Number.isInteger(yn) && yn >= 2000 && yn <= 2100 ? yn : thisYear
  const month = year != null && Number(sp.m) >= 1 && Number(sp.m) <= 12 ? Number(sp.m) : null
  const basis: Basis = sp.b === 'contract' ? 'contract' : 'cash'
  if (tab === 'ongoing') {
    // 보기 칩의 계약 건수(전체, 완료, 수출바우처)만 노션 캐시에서. 못 읽어도 운영보드 표는 그대로
    const [t, fin] = await Promise.all([readTrend().catch(() => null), Promise.all([getFinance(), getRates()]).catch(() => null)])
    const counts = fin && viewCounts(buildModel(fin[0].contracts, fin[0].payouts, fin[1], { year, month }, today, basis).contracts, boardCodes(t))
    // 보기를 옮겨도 고른 기간, 기준은 그대로
    const keep = (o: Record<string, string>) => { const s = new URLSearchParams(o); for (const k of ['y', 'm', 'b'] as const) if (sp[k]) s.set(k, sp[k]!); return `/admin/finance?${s}` }
    return (
      <div className="space-y-6">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold text-neutral-50">안건</h1>
          <div className="text-xs text-neutral-500">운영보드 기준(매일 아침 계산){t?.generated_at ? `, ${stamp(t.generated_at)}` : ''}</div>
        </div>
        <Views cur={sp.st === 'settle' ? 'settle' : 'ongoing'} {...ongoingCount(ongoingDeals(t))} ns={t?.people?.settle?.length ?? null} c={counts} href={{ all: keep({ tab: 'contracts' }), done: keep({ tab: 'contracts', st: 'done' }), voucher: keep({ tab: 'contracts', st: 'voucher' }), ongoing: keep({ tab: 'ongoing' }), settle: keep({ tab: 'ongoing', st: 'settle' }) }} />
        {!t ? <p className="rounded-lg border border-red-900 bg-red-950/40 px-4 py-2.5 text-xs text-red-400">추이 파일을 읽지 못했습니다. 잠시 뒤 다시 열어 보십시오.</p> : sp.st === 'settle' ? <SettleTab t={t} /> : <OngoingTab t={t} />}
      </div>
    )
  }

  let data: Awaited<ReturnType<typeof getFinance>>
  let rates: Rates
  let trend: FunnelTrend | null
  try {
    // 추이 파일(주간 잡): 안건별 정담당은 담당자를 쓰는 탭(개요 패널, 안건 담당자 필터, 담당자)에서, 사람 단면은 담당자 탭에서. 없거나 못 읽으면 지금처럼 계약 담당자(정)
    ;[data, rates, trend] = await Promise.all([getFinance(), getRates(), ['summary', 'contracts', 'owners', 'creators'].includes(tab) ? readTrend().catch(() => null) : null])
  } catch (e) {
    return (
      <div className="space-y-2 rounded-xl border border-red-900 bg-red-950/40 p-6">
        <h1 className="text-base font-semibold text-red-300">노션 데이터를 불러오지 못했습니다</h1>
        <p className="text-sm text-red-200/80">{e instanceof Error ? e.message : String(e)}</p>
        <p className="text-xs text-neutral-500">노션 연결(통합)이 노션 계약 DB, 지급내역 DB에 초대되어 있는지, 환경변수가 있는지 확인하십시오.</p>
      </div>
    )
  }

  const period = { year, month }
  // 퇴사자(인혁 261214): 구성원 DB 퇴사일(마지막 근무일)이 오늘 전인 사람. 「재직」 칸은 보지 않음. 값은 퇴사일, 아니면 null
  const goneOn = (n: string) => { const d = data.left?.[n]; return d && d < today ? d : null }
  const model = buildModel(data.contracts, data.payouts, rates, period, today, basis, data.bankLinks, data.alias, trend?.deal_owner ?? {}, Object.keys(data.left ?? {}).filter((n) => goneOn(n)))
  const board = boardCodes(trend) // 안건 탭 완료 칩: 운영보드 진행 중, 정산 중 유니크코드
  // 트위커 표시라 받을 돈에서 뺀 회차 가운데 예정일이 지난 것과 예정일 없는 것(미수 탭 안내, 미수 표의 noDue 범위와 같은 조건)
  const twLate = model.receivables.twikr.filter((x) => x.due && x.due < today)
  const twNone = model.receivables.twikr.filter((x) => !x.due)
  const tw = [...twLate, ...twNone]
  // 진행 중인 달과 아직 오지 않은 기간은 견주지 않음(덜 찬 기간이라 증감이 늘 크게 빠져 보임)
  const pp = (month != null ? ym(year!, month) >= today.slice(0, 7) : year != null && year > thisYear) ? null : priorPeriod(period, today)
  const prior = pp && tab === 'summary' ? buildModel(data.contracts, data.payouts, rates, pp, today, basis, data.bankLinks, data.alias, trend?.deal_owner ?? {}) : null
  // 지급 덜 붙은 달(개요 마진 타일): 하이라키 지도가 partial_cost로 표시한 달과 이번 달부터. 판정을 지도 하나에 둬서 둘이 어긋나지 않게(지도는 매체비 카드 원가도 셈)
  const partial = new Set(Object.entries(trend?.tree_months ?? {}).filter(([, rows]) => rows.some((r) => r.partial_cost)).map(([m]) => m))
  const isThin = (m: string) => partial.has(m) || m >= today.slice(0, 7)
  const all = tab === 'summary' ? buildModel(data.contracts, data.payouts, rates, { year: null, month: null }, today, basis, data.bankLinks, data.alias, trend?.deal_owner ?? {}) : null
  const span = (p: { year: number | null; month: number | null; upto?: number | null; cut?: string }) =>
    p.year == null ? '전체 기간' : p.month ? `${p.year}년 ${p.month}월` : p.cut ? `${p.year}년 1/1~${+p.cut.slice(5, 7)}/${+p.cut.slice(8, 10)}` : p.upto ? `${p.year}년 1~${p.upto}월` : `${p.year}년`
  const labels = { cur: span(period), prev: pp ? span(pp) : null }
  const calYm = year == null ? today.slice(0, 7) : month ? `${year}-${String(month).padStart(2, '0')}` : year === Number(today.slice(0, 4)) ? today.slice(0, 7) : `${year}-01`
  // 고른 연도와 올해는 계약이 없어도 선택 상자에 둠(없으면 상자는 「전체 기간」으로 보이는데 표는 그 연도로 걸러짐)
  const years = [...new Set([...(data.contracts.map((c) => c.contractDate?.slice(0, 4)).filter(Boolean) as string[]), String(thisYear), ...(year != null ? [String(year)] : [])])].sort().reverse()
  const q = (over: Partial<Search>) => {
    const s = new URLSearchParams()
    const keep = over.tab && over.tab !== tab ? {} : { f: sp.f, s: sp.s, o: sp.o, k: sp.k, st: sp.st, qt: sp.qt } // 탭을 옮기면 검색어, 정렬, 필터는 버림
    const merged = { tab, y: year == null ? 'all' : String(year), m: month ? String(month) : undefined, b: basis === 'contract' ? basis : undefined, ...keep, ...over }
    for (const [k, v] of Object.entries(merged)) if (v) s.set(k, v)
    return `/admin/finance?${s}`
  }

  // 자금 캘린더 출금 예정에서 뺀(사람 확인으로 막힌) 그 달 지급: 카드 note에 건수, 금액
  const byCode = new Map(data.contracts.filter((c) => c.code).map((c) => [c.id, c]))
  const held = tab === 'calendar' ? data.payouts.filter((p) => calBlocked(p) && payoutDue(p, byCode, today)?.startsWith(calYm)) : []
  // 13주 현금흐름(설계 261213): 은행 원장 고정비 + 계약 입금, 크리에이터 지급. 지난 지급 예정을 오늘로 넣으려고 1년 전 달부터 모음
  const ledger = data.ledger ?? []
  const end = ledgerEnd(ledger)
  const anchor = tab === 'calendar' ? cashAnchor(ledger, rates) : null
  const fixedMonths = Array.from({ length: 7 }, (_, i) => addMonth(today.slice(0, 7), i - 3)) // 고정비 표: 닫힌 석 달, 이번 달, 다음 석 달
  const horizon = new Date(Date.parse(today) + 90 * 86_400_000).toISOString().slice(0, 10)
  const outMonths: string[] = []
  if (tab === 'calendar') for (let ym = addMonth(today.slice(0, 7), -12); ym <= horizon.slice(0, 7); ym = addMonth(ym, 1)) outMonths.push(ym)
  const arrears = arrearsItems(data.arrears ?? [], today)
  const outlook = tab === 'calendar' ? cashOutlook([...arrears, ...outMonths.flatMap((ym) => calendarMonth(data.contracts, data.payouts, rates, ym, today, data.bankLinks)), ...fixedItems(ledger, rates, anchor?.at ?? today, horizon, data.recurring), ...recurOpenItems(data.recurOpen ?? []), ...expenseItems(data.expenses ?? [], anchor?.at ?? today, horizon)], anchor, today, 91, Number(process.env.CASH_FLOOR_KRW) || null) : null
  const calItems = tab === 'calendar' ? [...calendarMonth(data.contracts, data.payouts, rates, calYm, today, data.bankLinks), ...fixedItems(ledger, rates, `${calYm}-01`, monthEnd(`${calYm}-01`), data.recurring), ...recurOpenItems((data.recurOpen ?? []).filter((x) => x.date.startsWith(calYm))), ...arrears.filter((x) => x.date.startsWith(calYm)), ...expenseItems(data.expenses ?? [], end && end > `${calYm}-01` ? end : `${calYm}-01`, monthEnd(`${calYm}-01`)).filter((x) => x.date > (end ?? ''))].sort((a, b) => a.date.localeCompare(b.date) || b.krw - a.krw) : []

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl font-semibold text-neutral-50">{TABS.find(([k]) => k === tab)?.[1]}</h1>
          <div className="text-xs text-neutral-500">
            {tab === 'owners' ? '운영보드(매일 아침 계산), 노션 계약 DB, 지급내역 DB 기준' : tab === 'receivables' ? '노션 계약 DB, 은행 원장 기준' : '노션 계약 DB, 지급내역 DB 기준'}{tab === 'summary' && labels.prev ? `, 비교 ${labels.prev}` : ''}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <Fetched t={data.fetchedAt} />
        <form action={refreshFinance}>
          <RefreshButton />
        </form>
        {/* 미수(안건 탭 지난 미수, 매출채권 보기 포함)는 기간, 집계 기준과 무관. key: 링크로 기간이 바뀌면 상자도 새 값으로 */}
        {tab !== 'receivables' && !(tab === 'contracts' && (sp.st === 'overdue' || sp.st === 'receivable')) && <AutoForm key={[tab, year, month, basis].join('|')} className="flex flex-wrap items-center gap-2 text-sm" action="/admin/finance">
          <input type="hidden" name="tab" value={tab} />
          {/* 기준, 기간을 바꿔도 보던 크리에이터, 계약 상세와 검색, 정렬, 필터는 그대로 */}
          {(['sel', 'f', 's', 'o', 'k', 'st', 'qt'] as const).map((k) => sp[k] && <input key={k} type="hidden" name={k} value={sp[k]} />)}
          <select name="y" defaultValue={tab === 'calendar' ? calYm.slice(0, 4) : year == null ? 'all' : String(year)} className="rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1 text-neutral-200">
            <option value="all">전체 기간</option>
            {years.map((y) => (
              <option key={y} value={y}>{y}년</option>
            ))}
          </select>
          <select name="m" defaultValue={tab === 'calendar' ? String(+calYm.slice(5)) : month ? String(month) : ''} className="rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1 text-neutral-200">
            <option value="">연간</option>
            {Array.from({ length: 12 }, (_, i) => (
              <option key={i + 1} value={i + 1}>{i + 1}월</option>
            ))}
          </select>
          {/* 캐파와 담당, 안건, 자금 캘린더는 기준과 무관(계약일 기준, 날짜별 돈)이라 상자를 숨기고, 다른 탭으로 옮겨도 고른 기준이 남게 값만 넘김 */}
          {['owners', 'contracts', 'calendar'].includes(tab) ? basis === 'contract' && <input type="hidden" name="b" value="contract" /> : (
            <select name="b" defaultValue={basis} className="rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1 text-neutral-200">
              <option value="cash">현금 기준(입금)</option>
              <option value="contract">계약일 기준</option>
            </select>
          )}
        </AutoForm>}
        </div>
      </div>

      {tab === 'summary' && all && <Overview model={model} prior={prior} isThin={isThin} all={all} labels={labels} year={year} month={month} today={today} rates={rates} q={q} basis={basis} src={data} ongoing={ongoingDeals(trend)} ongoingAt={trend?.generated_at} settle={trend?.people?.settle ?? null} />}
      {tab === 'summary' && <BandMargin model={model} lines={trend?.band_lines ?? null} isThin={isThin} gap25={year == null || year < 2026} period={year == null ? '전체 기간' : `${year}년${month ? ` ${month}월` : ''}`} />}
      {tab === 'summary' && <BandShare src={data} rates={rates} today={today} isThin={isThin} fee={new Set((all?.contracts ?? []).filter(isFee).map((x) => x.c.id))} />}
      {(tab === 'owners' || tab === 'contracts' || tab === 'receivables') && data.aliasError && <p className="rounded-lg border border-red-900 bg-red-950/40 px-4 py-2.5 text-xs text-red-400">구성원 DB를 읽지 못해 담당자 이름을 별칭으로 묶지 못했습니다. 같은 사람이 여러 줄로 나뉠 수 있습니다: {data.aliasError}</p>}
      {tab === 'calendar' && data.recurError && <p className="rounded-lg border border-red-900 bg-red-950/40 px-4 py-2.5 text-xs text-red-400">정기지출 항목 DB를 읽지 못해 임대료 같은 정기 운영비를 결제일 대신 석 달 중앙값으로만 추정합니다: {data.recurError}</p>}
      {tab === 'calendar' && data.bankError && <p className="rounded-lg border border-red-900 bg-red-950/40 px-4 py-2.5 text-xs text-red-400">은행 원장을 읽지 못해 일부 입금 줄이 빠지고, 그 회차는 일부 입금을 빼지 않은 전액을 들어올 돈으로 표시합니다: {data.bankError}</p>}
      {tab === 'calendar' && <Calendar part="grid" items={calItems} ym={calYm} today={today} sel={sp.d} q={q} f={sp.f} s={sp.s} k={sp.k} st={sp.st}
        overdue={{ krw: model.receivables.buckets.filter((b) => b.alert).reduce((a, b) => a + b.krw, 0), n: model.receivables.buckets.filter((b) => b.alert).reduce((a, b) => a + b.count, 0), href: q({ tab: 'contracts', st: 'overdue' }) }}
        blocked={{ n: held.length, krw: held.reduce((a, p) => a + (netPayoutKrw(p, rates) ?? 0), 0) }} />}
      {outlook && <CashOutlook o={outlook} line={Number(process.env.CASH_FLOOR_KRW) || null} end={end} base={end ? fixedBase(end) : null} receivablesHref={q({ tab: 'receivables' })} error={data.ledgerError} />}
      {tab === 'calendar' && <FixedCosts months={fixedMonths} cur={today.slice(0, 7)} rows={fixedTable(ledger, rates, data.recurring ?? [], data.expenses ?? [], fixedMonths, arrears)} end={end} check={end ? fixedCheck(ledger, rates, fixedBase(end), data.recurring) : []} checkMonth={end ? fixedBase(end) : null} />}
      {tab === 'calendar' && <CashTrend />}
      {tab === 'calendar' && <Calendar part="list" items={calItems} ym={calYm} today={today} sel={sp.d} q={q} f={sp.f} s={sp.s} k={sp.k} st={sp.st}
        overdue={{ krw: model.receivables.buckets.filter((b) => b.alert).reduce((a, b) => a + b.krw, 0), n: model.receivables.buckets.filter((b) => b.alert).reduce((a, b) => a + b.count, 0), href: q({ tab: 'contracts', st: 'overdue' }) }}
        blocked={{ n: held.length, krw: held.reduce((a, p) => a + (netPayoutKrw(p, rates) ?? 0), 0) }} />}
      {tab === 'contracts' && (!sp.st || sp.st === 'voucher' || sp.st === 'done') && <Views cur={sp.st === 'voucher' || sp.st === 'done' ? sp.st : 'all'} {...ongoingCount(ongoingDeals(trend))} ns={trend?.people?.settle?.length ?? null} c={viewCounts(model.contracts, board)} href={{ all: q({ st: undefined, sel: undefined }), done: q({ st: 'done', sel: undefined }), voucher: q({ st: 'voucher', sel: undefined }), ongoing: q({ tab: 'ongoing' }), settle: q({ tab: 'ongoing', st: 'settle' }) }} />}
      {tab === 'contracts' && <Contracts model={model} rates={rates} sel={sp.sel} q={q} f={sp.f} s={sp.s} o={sp.o} st={sp.st} today={today} board={board} />}
      {tab === 'creators' && <Creators model={model} rates={rates} all={data.payouts} contracts={data.contracts} ig={data.ig} igError={data.igError} today={today} sel={sp.sel} q={q} f={sp.f} s={sp.s} basis={basis} isThin={isThin} pinned={!!only} />}
      {tab === 'owners' && <Owners model={model} q={q} s={sp.s} year={year} trend={trend} sel={sp.sel} qt={sp.qt} src={data} rates={rates} today={today} isThin={isThin} cur={labels.cur} goneOn={goneOn} />}
      {tab === 'basis' && <Basis model={model} rates={rates} basis={basis} src={data} q={q} />}
      {tab === 'receivables' && tw.length > 0 && (
        <details className="rounded-lg border border-neutral-800 bg-neutral-900/60 px-4 py-2.5 text-xs text-neutral-400">
          <summary className="cursor-pointer">트위커 공급 계약 {([['예정일이 지난 회차', twLate], ['예정일 없는 회차', twNone]] as const).filter(([, l]) => l.length > 0).map(([k, l], i) => (
            <span key={k}>{i > 0 && ', '}{k} <span className="text-neutral-200">{l.length}건</span>(<span title={won(l.reduce((a, x) => a + x.krw, 0))}>{won2(l.reduce((a, x) => a + x.krw, 0))}</span>)</span>
          ))}은 미수에서 제외</summary>
          <p className="mt-2">공급자가 트위커이고 대금을 트위커 계좌로 받는 계약이라 코리너스 미수가 아닙니다. 노션 계약 비고의 「공급자 트위커」로 판정합니다.</p>
          <div className="mt-2 space-y-1 overflow-x-auto tabular-nums">
            {tw.map((x, i) => (
              <p key={`${x.c.id}-${i}`} className="grid grid-cols-[16rem_4rem_6rem_6rem] gap-3">
                <span className="text-neutral-200">{x.c.code}</span>
                <span>{x.label ?? x.part}</span>
                <span>{x.due ?? '예정일 없음'}</span>
                <span className="text-right text-neutral-200" title={won(x.krw)}>{won2(x.krw)}</span>
              </p>
            ))}
          </div>
        </details>
      )}
      {tab === 'receivables' && data.bankError && <p className="rounded-lg border border-red-900 bg-red-950/40 px-4 py-2.5 text-xs text-red-400">{bankWarn(data.bankError)}</p>}
      {tab === 'receivables' && <OverdueTable model={model} today={today} bankError={data.bankError} noDue />}
    </div>
  )
}

/** 매출 통화별 나눔 글(원화 환산). 통화가 하나뿐이면 빈 글 */
const curSplit = (o: ByCur) => {
  const xs = CURS.filter((k) => o[k])
  return xs.length > 1 ? xs.map((k) => `${CUR_NAME[k]} ${won2(o[k] ?? 0)}`).join(', ') : ''
}

const REV = COLOR.in // 매출 쪽 계열(받을 돈 포함)
const SET = COLOR.out // 정산 쪽 계열(줄 돈 포함)
const ALERT = COLOR.bad
const ym = (y: number, m: number) => `${y}-${String(m).padStart(2, '0')}`

export type Labels = { cur: string; prev: string | null }

/** 직전 기간 대비 증감. good: 오르면 좋은 지표인지(정산은 색 없이 부호만) */
const thin = (cur: number, prev: number | null) => !prev || Math.abs(prev) * 10 < Math.abs(cur)

function Delta({ cur, prev, good }: { cur: number; prev: number | null; good: boolean | null }) {
  if (prev == null || thin(cur, prev)) return null // 비교 기간 기록이 없거나 너무 적으면 증감을 쓰지 않음
  const r = (cur - prev) / Math.abs(prev)
  const up = r >= 0
  const color = good == null ? undefined : up === good ? COLOR.good : COLOR.bad
  return <span className="font-medium text-neutral-300" style={{ color }}>{up ? '▲' : '▼'} {Math.abs(r * 100).toFixed(1)}%</span>
}

// 텍스트 화살표 대신 lucide 아이콘(261116 감사). 링크에 inline-flex items-center gap-1 whitespace-nowrap 을 같이 줘 줄바꿈되지 않게
const Arrow = () => <ArrowRight aria-hidden className="h-4 w-4 shrink-0" />
const MORE = 'inline-flex items-center gap-1 whitespace-nowrap text-xs text-neutral-400 hover:text-neutral-200'

/** 입금은 됐는데 크리에이터 지급이 하나도 연결되지 않은 계약(계약 단위 마진에서 빠짐), 안건 탭 st=nolink.
 * 개요 할 일 카드로는 쓰지 않음(인혁 261113). 계약 DB 「크리에이터 지급 없음」 체크 계약은 원래 비용이 없어 뺌(261120) */
const noLinkPaid = (x: Model['contracts'][number]) => x.c.source !== 'sheet' && !x.c.noPayout && x.supply != null && !x.payouts.length && x.received > 0

// 발생 기준의 정산은 연결된 지급만이라 매출 − 정산이 연결 없는 계약 공급가만큼 부풀어(261113 확인) 발생 기준에선 계약 단위를 씀
const NET_HINT = '이 기간 매출(입금된 공급가)에서 정산(송금 완료)을 뺀 값입니다. 계약을 고르지 않은 회사 전체 숫자이고, 입금과 송금 시점이 달라 달마다 출렁입니다.'

// 개요 카드 부가세 기준(인혁 261125): 손익(매출, 정산, 마진)은 부가세 제외, 잔액(매출채권, 미지급금)은 실제 주고받을 돈이라 부가세 포함
const REVENUE_HINT = (cb: boolean) =>
  `부가세: 부가세를 뺀 공급가로 셉니다. 부가세는 고객사에게 받아 세무서에 내는 돈이라 매출이 아닙니다.\n기간: ${cb ? '계약일이 속한 달에 계약 공급가 전액을 넣습니다.' : '고객사가 입금한 달에 그 회차 공급가를 넣습니다.'}`
const SETTLED_HINT = '부가세: 부가세를 뺀 공급가로 셉니다. 세금계산서 VAT 포함 지급은 1.1로 나눕니다. 부가세는 매입세액 공제로 돌려받아 비용이 아닙니다.\n원천세: 3.3% 공제 전 지급액입니다.\n범위: 지급내역 DB의 크리에이터 지급만 셉니다. 인건비, 운영비, 카드 대금은 빠집니다.'
const RECEIVABLE_HINT = '정의: 입금 전 회차의 합계에서 은행에 일부 들어온 금액을 뺀 남은 금액입니다.\n부가세: 부가세까지 셉니다. 고객사가 실제로 보내야 할 돈이기 때문입니다. 부가세까지 다 들어와야 입금 완료로 봅니다.\n수출바우처: 기관 공급가와 고객사 부가세를 따로 셉니다.\n매출과 비교: 계약일 기준 매출 − 현금 기준 매출은 이 잔액이 아니라 그 기간에 늘어난 미수(공급가)에 가깝습니다. 이 잔액은 지난 기간 계약 몫, 부가세, 입금 예정일이 오지 않은 회차까지 셉니다.'
const PAYABLE_HINT = '부가세: 부가세까지 셉니다. 크리에이터에게 실제로 보낼 돈이기 때문입니다. 세금계산서 VAT 포함은 지급액 그대로, VAT 별도는 부가세 10%를 더합니다.\n원천세: 사업소득은 3.3% 공제 전 금액입니다. 원천세도 세무서로 나가는 돈입니다.'

const marginHint = (cb: boolean) =>
  `크리에이터 지급이 연결된 수입 계약만 셉니다. 계약마다 공급가에서 연결된 지급 합(종결, 해제 금지 보류는 뺌)을 빼고, 평균 마진율은 마진 합 ÷ 그 계약들의 공급가 합입니다. 지급이 하나도 연결되지 않은 계약은 비용을 몰라 뺍니다(공급가 전액이 마진으로 잡히지 않게). 계약 DB에 「크리에이터 지급 없음」을 체크한 계약은 원가 0으로 넣습니다. ${cb ? '기간은 매출, 정산과 같은 계약일 기준이지만, 지급 연결 없는 계약이 빠져 매출 − 정산과 다릅니다.' : '기간은 계약일 기준이라 옆의 매출(입금된 달), 정산(송금한 달)과 빼서 맞지 않습니다.'}`

// 개요 마진 타일(인혁 261204): 원가 확정 계약만. 노션 「영업이익 목표와 계약 금액 구간별 목표 마진」과 같은 기준
const CONFIRMED_HINT = `원가가 확정된 계약만 셉니다. 계약마다 공급가에서 연결된 지급 합(종결, 해제 금지 보류는 뺌)을 빼고, 마진율은 마진 합 ÷ 그 계약들의 공급가 합입니다.\n빼는 계약: 지급이 하나도 연결되지 않은 계약, 원가 미확정과 원가 누락 의심 계약, 수출바우처 계약, 그리고 지급이 덜 붙은 달(하이라키 지도가 「지급 덜 붙음」으로 표시한 달과 이번 달부터)의 계약입니다.\n왜 빼나: 크리에이터 지급은 다다음 달 말에 나가 최근 달 계약은 지급 행이 덜 붙어 있습니다. 붙은 지급만 빼면 마진율이 실제보다 높게 나옵니다.`

/** ['2026-01', '2026-09', '2026-10'] → 「1월, 9~10월」 */
function monthSpan(ms: string[]) {
  const n = ms.map((m) => +m.slice(5)), out: string[] = []
  for (let i = 0; i < n.length; i++) {
    let j = i
    while (j + 1 < n.length && n[j + 1] === n[j] + 1) j++
    out.push(i === j ? `${n[i]}월` : `${n[i]}~${n[j]}월`)
    i = j
  }
  return out.join(', ')
}

/** 가로 막대 한 줄: 이름, 막대, 금액, 보조 글 */
function BarRow({ label, value, max, color, aside, href }: { label: string; value: number; max: number; color: string; aside?: string; href?: string }) {
  const name = href ? <Link href={href} className="hover:text-neutral-50 hover:underline">{label}</Link> : label
  return (
    <div className="grid grid-cols-[9rem_1fr_7.5rem] items-center gap-3 text-sm">
      <span className="truncate text-neutral-300" title={label}>{name}</span>
      <span className="h-2.5 rounded-r bg-neutral-800/60">
        <span className="block h-2.5 rounded-r" style={{ width: `${value && max ? Math.max(1, (value / max) * 100) : 0}%`, background: color }} />
      </span>
      <span className="text-right tabular-nums text-neutral-200">
        {won2(value)}
        {aside && <span className="block whitespace-nowrap text-xs text-neutral-500">{aside}</span>}
      </span>
    </div>
  )
}

// 공급가 구간 이름(BandShare, ReverseLive): MARGIN_BANDS 이름표와 같은 「1천만」 표기
const bandMan = (x: number) => (x >= 1e7 && x % 1e7 === 0 ? `${x / 1e7}천만` : `${(x / 1e4).toLocaleString('ko-KR')}만`)
const bandLabel = (b: Band) => (b.hi == null ? `${bandMan(b.lo)} 이상` : b.lo === 0 ? `${bandMan(b.hi)} 미만` : `${bandMan(b.lo)}~${bandMan(b.hi)}`)

function Legend({ items }: { items: [string, string][] }) {
  return (
    <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-neutral-400">
      {items.map(([label, color]) => (
        <span key={label} className="flex items-center gap-1.5 whitespace-nowrap">
          <span className="h-2.5 w-2.5 rounded-sm" style={{ background: color }} />
          {label}
        </span>
      ))}
    </div>
  )
}

/** 안건 탭 보기 전환(인혁 261130 「진행 중 안건이랑 안건 합칠 수 있지 않나」): 노션 계약 전체 | 운영보드 진행 중 안건. 출처가 달라 표는 따로, 메뉴만 하나 */
// 보기 탭 숫자: 운영보드 「진행 중」만 세고 진행 전, 섭외 중은 곧 시작으로 따로(아래 「진행 중」 카드와 같은 수)
const ongoingCount = (d: Deal[] | null) => ({ n: d ? d.filter((x) => x.status === '진행 중').length : null, soon: d?.filter((x) => x.status !== '진행 중').length ?? 0 })
// 필터 칩(안건 탭 보기, 자금 캘린더 입출금 표가 같이 씀). 칩 글자는 중립색, 고른 칩만 표면 한 단계(261116 감사: 상태 칩마다 다른 색이라 강조가 묻힘)
const chip = (on: boolean) => `rounded-full border border-neutral-800 px-2 py-0.5 ${on ? 'bg-neutral-800 text-neutral-100' : 'text-neutral-400 hover:text-neutral-200'}`
// 완료(인혁 261215): 운영보드 진행 중(곧 시작 포함)에도 정산 중에도 없고, 받을 회차가 없고, 송금 전 연결 지급도 없는 계약(종결, 해제 금지 보류는 나가지 않을 행).
// 그 밖(보드는 끝났는데 받을 돈이나 보낼 돈이 남은 계약)은 칩 없이 전체에만 듦
const boardCodes = (t: FunnelTrend | null) => new Set([...(ongoingDeals(t) ?? []), ...(t?.people?.settle ?? [])].map((x) => x.code).filter(Boolean))
const isDone = (x: ContractRow, board: Set<string>) => !board.has(x.c.code) && !x.open && x.payouts.every((p) => p.status === '송금 완료' || isDead(p))
const viewCounts = (rows: ContractRow[], board: Set<string>) => ({ all: rows.length, done: rows.filter((x) => isDone(x, board)).length, voucher: rows.filter((x) => x.c.voucher).length })
type View = 'all' | 'ongoing' | 'settle' | 'done' | 'voucher'
const VIEW_TIP = '전체와 완료: 고른 기간에 계약 기준일이 든 노션 계약 수입니다. 수출바우처도 같습니다.\n진행 중, 정산 중: 운영보드 지금 상태라 기간과 무관합니다.\n완료: 운영보드 진행 중(곧 시작 포함)에도 정산 중에도 없고, 받을 회차가 없고, 송금 전 크리에이터 지급도 없는 계약입니다(종결, 해제 금지 보류는 뺌).\n그 밖: 운영보드에선 끝났는데 받을 회차나 송금 전 지급이 남은 계약은 전체에만 듭니다.\n수출바우처: 상태가 아니라 계약 유형이라 진행 중, 정산 중, 완료와 겹칩니다.'
function Views({ cur, n, soon, ns, c, href }: { cur: View; n: number | null; soon: number; ns?: number | null; c?: ReturnType<typeof viewCounts> | null; href: Record<View, string> }) {
  const k = (x?: number | null) => (x != null ? ` ${x}` : '')
  return (
    <div className="flex flex-wrap items-center gap-1.5 text-xs">
      <Link href={href.all} className={chip(cur === 'all')}>전체{k(c?.all)}</Link>
      <Link href={href.ongoing} className={chip(cur === 'ongoing')}>진행 중{k(n)}{soon ? `(곧 시작 ${soon})` : ''}</Link>
      {ns != null && <Link href={href.settle} className={chip(cur === 'settle')}>정산 중{k(ns)}</Link>}
      <Link href={href.done} className={chip(cur === 'done')}>완료{k(c?.done)}</Link>
      <span className="mx-1 text-neutral-700">|</span>
      <Link href={href.voucher} className={chip(cur === 'voucher')}>수출바우처{k(c?.voucher)}</Link>
      <Info text={VIEW_TIP} />
    </div>
  )
}

type Src = Pick<FinanceData, 'bankError'>
// 은행 원장을 못 읽으면 노션만으로 계속 셈(source.ts). 개요와 미수 탭이 같은 경고(미수 역할은 미수 탭만 봄, 261113 감사)
const bankWarn = (e: string) => `은행 원장을 읽지 못해 일부 입금을 빼지 않은 회차 전액을 매출채권으로 셉니다. 수출바우처 고객사 부가세는 이미 받았어도 미수로 잡힐 수 있습니다: ${e}`

function Overview({ model, prior, isThin, all, labels, year, month, today, rates, q, basis, src, ongoing, ongoingAt, settle }: {
  model: Model; prior: Model | null; isThin: (month: string) => boolean; all: Model; labels: Labels; year: number | null; month: number | null; today: string; rates: Rates; q: (o: Partial<Search>) => string; basis: Basis; src: Src
  ongoing: Deal[] | null; ongoingAt?: string; settle: SettleDeal[] | null
}) {
  const cb = basis === 'contract'
  const s = model.summary
  const sure = confirmedMargin(model.contracts, isThin)
  const pSure = prior ? confirmedMargin(prior.contracts, isThin) : null
  const net = cb ? sure.margin : s.revenue - s.settled
  const cover = pct(s.revenue ? s.linkedRevenue / s.revenue : null) // 매출 가운데 지급이 연결된 계약의 몫(매출과 같은 기준)
  const p = prior?.summary ?? null
  // 지급내역 DB는 2025-12-30부터 쌓였고 2025년 지급은 소급 등록 중(1~6월 국내 원화 빠짐, 계약 연결 일부)이라 2025년 이전과의 정산, 마진 비교는 뜻이 없음
  const pyear = priorPeriod({ year, month }, today)?.year
  const payGap = pyear != null && pyear < 2026
  const gap25 = !cb && (year == null || year < 2026) ? ', 2025년 지급은 소급 등록 중이라 정산이 적고 마진이 높게 나옵니다' : ''
  const byMonth = new Map(all.monthly.map((r) => [r.month, r]))
  const thisYear = Number(today.slice(0, 4))
  const thisMonth = Number(today.slice(5, 7))
  // 차트는 고른 해의 1~12월(전체면 올해)
  const cy = year ?? thisYear
  const flow = Array.from({ length: 12 }, (_, i) => {
    const r = byMonth.get(ym(cy, i + 1))
    const v = { in: r?.revenue ?? 0, out: r?.settled ?? 0 }
    // 올해의 오지 않은 달은 순증감 선을 끊음(0으로 떨어져 보이지 않게)
    return { label: `${i + 1}월`, ...v, net: cy === thisYear && i + 1 > thisMonth ? null : v.in - v.out }
  })
  const flowSum = flow.reduce((a, x) => ({ in: a.in + x.in, out: a.out + x.out, net: a.net + (x.net ?? 0) }), { in: 0, out: 0, net: 0 })
  const flowNames = cb ? { in: '매출(계약일 기준)', out: '정산(계약일 기준)', net: '차이(마진 아님)' } : { in: '입금(계약)', out: '출금(크리에이터 지급)', net: '순증감' }
  // 카드 아래 한 줄(인혁 261130 가독성): 비교 기간만. 당시 값, 통화 구성 같은 자세한 설명은 카드 ⓘ로
  const vs = (cur: number, v: number | undefined, fallback: string) =>
    p == null ? fallback : !v ? `${labels.prev} 기록 없음` : thin(cur, v) ? `${labels.prev} 기록 적음` : `${labels.prev} 대비`
  const then = (v: number | undefined) => (p != null && v ? `\n비교: ${labels.prev} 당시 ${won2(v)}입니다.` : '')

  const buckets = model.receivables.buckets
  const overdue = buckets.filter((b) => b.alert)
  const overdueN = overdue.reduce((a, b) => a + b.count, 0)
  const overdueKrw = overdue.reduce((a, b) => a + b.krw, 0)
  const noDue = buckets[buckets.length - 1]
  const held = model.payables.find((b) => b.label === '보류')
  const late = model.receivables.open.filter((o) => o.due && o.due < today).slice(0, 6)
  const heldRows = all.creators
    .flatMap((c) => c.payouts)
    .filter((x) => x.status === '보류')
    .sort((a, b) => (grossPayoutKrw(b, rates) ?? 0) - (grossPayoutKrw(a, rates) ?? 0))
    .slice(0, 5)
  // [제목, 건수, 금액, 이동, 강조]
  const todo: [string, string, number, string, boolean][] = []
  if (overdueN) todo.push(['입금 예정일이 지난 매출채권', `${overdueN}건`, overdueKrw, q({ tab: 'contracts', st: 'overdue' }), true])
  if (held?.count) todo.push(['보류 중인 지급', `${held.count}행`, held.krw, '/admin/payouts?v=rows&st=보류', true])
  if (noDue.count) todo.push(['입금 예정일이 없는 매출채권', `${noDue.count}건`, noDue.krw, q({ tab: 'contracts', st: 'receivable' }), false])
  if (model.gaps.unlinkedOpen.count) todo.push(['수입 계약에 연결되지 않은 지급', `송금 전 ${model.gaps.unlinkedOpen.count}행, 부가세 제외`, model.gaps.unlinkedOpen.krw, '/admin/payouts?v=rows&st=송금%20완료%20제외&nc=none', false])

  const bMax = Math.max(...buckets.map((b) => b.krw))
  const pMax = Math.max(1, ...model.payables.map((b) => b.krw))
  const topCreators = model.creators.filter((c) => c.revenue > 0).slice(0, 8)
  const cMax = Math.max(1, ...topCreators.map((c) => c.revenue))
  const topOwners = model.owners.slice(0, 8)
  const oSure = ownerConfirmed(model.contracts, model.alias, model.dealOwner, isThin)
  const oMax = Math.max(1, ...topOwners.map((o) => o.supply))
  let accRev = 0
  let accSet = 0
  // 월별 표 통화 칸: 고른 기간에 매출이 있는 통화가 둘 이상일 때만
  const monthCurs = CURS.filter((k) => model.monthly.some((r) => r.revenueByCur[k]))
  if (monthCurs.length < 2) monthCurs.length = 0

  return (
    <div className="space-y-6">
      {/* 머리 안내 상자는 뺌(인혁 261130 가독성). 기준 설명은 기준 탭과 카드 ⓘ, 은행 원장 오류만 보임 */}
      {src.bankError && <p className="rounded-lg border border-red-900 bg-red-950/40 px-4 py-2.5 text-xs text-red-400">{bankWarn(src.bankError)}</p>}

      {todo.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-neutral-100">지금 볼 것 <span className="ml-1 text-xs font-normal text-neutral-500">손이 필요한 항목, 누르면 해당 목록으로</span></h2>
          <div className={`grid grid-cols-1 gap-3 sm:grid-cols-2 ${['', 'xl:grid-cols-1', 'xl:grid-cols-2', 'xl:grid-cols-3', 'xl:grid-cols-4', 'xl:grid-cols-5'][todo.length]}`}>
            {todo.map(([title, count, krw, href, alert]) => (
              <Link key={title} href={href} className="flex flex-col justify-between gap-3 rounded-xl border border-neutral-800 bg-neutral-900 p-4 hover:bg-neutral-800/60">
                <p className={`text-xs ${alert ? 'text-red-400' : 'text-neutral-400'}`}>{title}</p>
                <p className="text-2xl font-semibold text-neutral-50" title={won(krw)}>{eok(krw)}</p>
                <p className="flex items-center justify-between text-xs text-neutral-500">
                  <span>{count}</span>
                  <Arrow />
                </p>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Tile label={cb ? '매출 (계약일 기준)' : '매출 (입금 기준)'} value={eok(s.revenue)} full={won(s.revenue)} delta={<Delta cur={s.revenue} prev={p?.revenue ?? null} good />} tipAlign="left"
          hint={`${REVENUE_HINT(cb)}${then(p?.revenue)}${curSplit(s.revenueByCur) ? `\n통화: ${curSplit(s.revenueByCur)}입니다.` : ''}`}
          note={`부가세 제외, ${vs(s.revenue, p?.revenue, cb ? '계약일의 달' : '입금된 달')}`} />
        <Tile label={cb ? '정산 (계약일 기준)' : '정산 (송금 기준)'} value={eok(s.settled)} full={won(s.settled)} delta={<Delta cur={s.settled} prev={payGap ? null : p?.settled ?? null} good={null} />}
          hint={`${SETTLED_HINT}\n기간: ${cb ? '연결된 지급(종결 제외)을 계약일의 달에 넣습니다.' : '송금 완료한 지급을 송금한 달에 넣습니다.'}${s.settledEst ? ` 그중 ${won2(s.settledEst)}은 송금일이 없어 신청한 달로 어림했습니다.` : ''}${payGap ? `\n비교: ${labels.prev}은 지급 자료가 불완전해 비교하지 않습니다.` : then(p?.settled)}`}
          note={`부가세 제외, ${payGap ? '비교 생략' : vs(s.settled, p?.settled, cb ? '계약일의 달' : '송금한 달')}${gap25}`} />
        <Tile label={cb ? '마진 (계약 단위)' : '마진 (현금, 전체)'} value={cb && !sure.n ? '미확정' : eok(net)} full={won(net)} delta={<Delta cur={net} prev={payGap || !p ? null : cb ? (sure.thin.length || pSure?.thin.length ? null : pSure!.margin) : p.revenue - p.settled} good />} side={`마진율 ${pct(cb ? sure.rate : s.revenue ? net / s.revenue : null)}`}
          hint={`${cb ? CONFIRMED_HINT : NET_HINT}\n부가세: 매출과 지급 모두 부가세를 뺀 금액끼리 뺍니다.\n${cb ? `${sure.thin.length ? `이번 기간: ${monthSpan(sure.thin)} 계약은 지급이 덜 붙어 뺐습니다. 지급이 붙는 대로 넣습니다.\n` : ''}빠진 계약까지 넣은 마진율은 ${pct(s.marginRate)}(지급 연결 계약 ${s.marginN}건)이고, 지급이 덜 붙은 계약이 섞여 높게 나옵니다.\n셈: 원가 확정 계약 ${sure.n}건, 공급가 ${won2(sure.supply)} − 지급 ${won2(sure.supply - sure.margin)}입니다.` : `셈: 매출 ${won2(s.revenue)} − 정산 ${won2(s.settled)}입니다. 원가 확정 계약 ${sure.n}건 기준 마진율은 ${pct(sure.rate)}입니다(계약일 기준 마진 타일과 같은 값). 이 기간 매출의 ${cover}가 지급이 연결된 계약에서 들어왔습니다.`}${payGap ? `\n비교: ${labels.prev}은 지급 자료가 불완전해 비교하지 않습니다.` : ''}`}
          note={cb ? `부가세 제외, 원가 확정 ${sure.n}건(매출의 ${pct(s.revenue ? sure.supply / s.revenue : null)})${sure.thin.length ? `, ${monthSpan(sure.thin)} 지급 덜 붙어 제외` : ''}` : `부가세 제외, 매출 − 정산${gap25}`} />
        <Tile label="매출채권 (현재 잔액)" href={q({ tab: 'contracts', st: 'receivable' })} value={eok(s.receivable)} full={won(s.receivable)} hint={`${RECEIVABLE_HINT}\n기간: 고른 기간과 무관한 오늘 잔액입니다.`} note={`부가세 포함, 예정일 지남 ${eok(overdueKrw)}`} />
        <Tile label="미지급금 (현재 잔액)" href="/admin/payouts" value={eok(s.payable)} full={won(s.payable)} hint={`${PAYABLE_HINT}\n기간: 고른 기간과 무관한 오늘 잔액입니다. 보류 ${won2(s.held)}은 따로 셉니다.\n정산 마스터: 「송금 진행 중」과 「대기, 보류」를 더하고 보류를 뺀 값입니다(그 밖의 상태 포함).`} note={`부가세 포함, 보류 ${eok(s.held)} 별도`} />
      </div>

      {/* 진행 중 안건(인혁 261130): 운영보드 기준, 기간과 무관. 안건 탭 「진행 중 안건」 보기와 같은 집계(ongoingDeals) */}
      {ongoing && (
        <Link href={q({ tab: 'ongoing' })} className="relative flex flex-wrap items-center gap-x-10 gap-y-3 rounded-xl border border-neutral-800 bg-neutral-900 py-4 pl-5 pr-12 hover:bg-neutral-800/60">
          <p className="text-sm font-semibold text-neutral-100">
            진행 중 안건
            <span className="block text-xs font-normal text-neutral-500">운영보드 기준, 기간과 무관{ongoingAt ? `, ${stamp(ongoingAt)}` : ''}</span>
          </p>
          {ORDER.map((st) => {
            const xs = ongoing.filter((x) => x.status === st)
            if (!xs.length) return null
            return (
              <p key={st} className="text-xs text-neutral-400">
                {st}
                <span className="block text-xl font-semibold tabular-nums text-neutral-50">{xs.length}건 <span className="text-xs font-normal text-neutral-500">크리에이터 {xs.reduce((n, x) => n + dealHeads(x), 0)}명</span></span>
              </p>
            )
          })}
          {ongoing.some(needsFix) && (
            <p className="text-xs text-amber-300">
              확인 필요
              <span className="block text-xl font-semibold tabular-nums">{ongoing.filter(needsFix).length}건</span>
            </p>
          )}
          {/* 정산 중(인혁 261201 「정산 중은 따로 셈」): 진행 중 셈과 따로. 화살표는 줄바꿈과 무관하게 오른쪽 가운데 고정 */}
          {settle && (
            <p className="text-xs text-neutral-400">
              정산 중
              <span className="block text-xl font-semibold tabular-nums text-neutral-50">{settle.length}건 <span className="text-xs font-normal text-neutral-500">{SETTLE.map((s) => `${s.replace(' 정산 중', '')} ${settle.filter((x) => x.status === s).length}`).join(', ')}</span></span>
            </p>
          )}
          <span className="absolute right-5 top-1/2 -translate-y-1/2 text-neutral-500"><Arrow /></span>
        </Link>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="lg:col-span-2">
          <Panel
            title={(
              <span className="inline-flex items-center gap-1">
                {cb ? '월별 매출과 정산 (계약일 기준)' : '월별 현금 유출입'}
                <Info text={cb
                  ? '기간: 계약일의 달에 계약 전액과 연결 지급액을 넣습니다. 종결, 해제 금지 보류 지급은 뺍니다.\n부가세: 뺀 금액입니다.\n차이: 지급이 연결되지 않은 계약 공급가가 그대로 남아 마진보다 큽니다. 마진은 위 마진 타일입니다.'
                  : '은행 잔고 변화가 아닙니다.\n입금: 노션 계약 DB에 입금일이 적힌 계약과 은행 원장에서 공급가를 따로 받은 것으로 맞춘 입금만, 입금된 달의 공급가입니다.\n출금: 지급내역 DB의 크리에이터 지급만, 송금 완료한 달의 지급액(원천징수 전)입니다. 인건비, 운영비, 세금, 카드 대금이 빠져 실제 은행 출금보다 훨씬 적습니다.\n통장 금액(부가세 포함, 실지급액)은 자금 캘린더에 있습니다.'} />
              </span>
            )}
            sub={`${cy}년, 부가세 제외${cb ? '' : '. 은행 잔고가 아니라 계약 입금과 크리에이터 지급만입니다'}`}
            action={<Legend items={[[`${flowNames.in} ${eok(flowSum.in)}`, REV], [`${flowNames.out} ${eok(flowSum.out)}`, SET], [`${flowNames.net} ${eok(flowSum.net)}`, NET_COLOR]]} />}>
            <CashflowChart data={flow} inColor={REV} outColor={SET} names={flowNames} />
          </Panel>
        </div>

        <Panel id="receivables" title={<span className="inline-flex items-center gap-1">매출채권 만기<Info text={`입금 전 회차 ${model.receivables.open.filter((o) => !o.label).length}건과 고객사 부가세 ${model.receivables.open.filter((o) => o.label).length}건입니다.\n금액: 부가세 포함, 일부 입금을 뺀 남은 금액입니다.\n기준: 입금 예정일(정산일), 오늘 ${today}입니다.`} /></span>} sub="부가세 포함, 입금 예정일 기준" action={<Link href={q({ tab: 'contracts', st: 'receivable' })} className={MORE}>매출채권 전체 <Arrow /></Link>}>
          <div className="space-y-2.5">
            {buckets.map((b) => (
              <BarRow key={b.label} label={b.label} value={b.krw} max={bMax} color={b.alert ? ALERT : REV} aside={`${b.count}건`} />
            ))}
          </div>
          {model.gaps.bankOverpaidVat > 0 && <p className="text-xs text-amber-200/90">수출바우처 {model.gaps.bankOverpaidVat}건은 고객사 부가세 더 들어옴(은행 원장 부가세 입금이 계약 부가세보다 많음)</p>}
          {model.gaps.bankAmbiguous > 0 && <p className="text-xs text-amber-200/90">은행 입금 연결 {model.gaps.bankAmbiguous}건은 여러 계약 후보라 사람 판정 필요(매출채권에서 빼지 않음)</p>}
          {late.length > 0 && (
            <div className="space-y-1 border-t border-neutral-800 pt-3">
              <p className="text-xs text-neutral-500">예정일이 가장 오래 지난 회차</p>
              {late.map((o, i) => (
                <Link key={`${o.c.id}-${i}`} href={q({ tab: 'contracts', y: 'all', m: undefined, sel: o.c.id })} className="grid grid-cols-[1fr_auto_6.5rem] items-baseline gap-3 rounded px-1 py-1 text-sm hover:bg-neutral-800/40">
                  <span className="truncate text-neutral-300" title={o.c.code}>{o.c.brand || o.c.code}{o.label ? ` ${o.label}` : ''}</span>
                  <span className="text-xs tabular-nums text-neutral-500">{o.due}, {Math.round((Date.parse(today) - Date.parse(o.due!)) / 86_400_000)}일 지남</span>
                  <span className="text-right tabular-nums text-neutral-200">{won2(o.krw)}</span>
                </Link>
              ))}
            </div>
          )}
        </Panel>

        <Panel id="payables" title={<span className="inline-flex items-center gap-1">미지급금 상태<Info text={'송금 완료가 아닌 지급내역입니다.\n금액: 부가세 포함(세금계산서 VAT 별도는 10% 더함), 원천세 공제 전, 원화 환산입니다.'} /></span>} sub="부가세 포함, 송금 완료 전 지급" action={<span className="flex shrink-0 gap-3"><Link href="/admin/payouts" className={MORE}>정산 마스터에서 보기 <Arrow /></Link><Link href={q({ tab: 'creators' })} className={MORE}>크리에이터 전체 <Arrow /></Link></span>}>
          <div className="space-y-2.5">
            {model.payables.map((b) => (
              <BarRow key={b.label} label={b.label} value={b.krw} max={pMax} color={b.alert ? ALERT : SET} aside={`${b.count}행`} />
            ))}
          </div>
          {heldRows.length > 0 && (
            <div className="space-y-1 border-t border-neutral-800 pt-3">
              <p className="text-xs text-neutral-500">금액이 큰 보류 지급</p>
              {heldRows.map((x) => (
                <div key={x.id} className="grid grid-cols-[1fr_auto_6.5rem] items-baseline gap-3 px-1 py-1 text-sm">
                  <span className="truncate text-neutral-300">{x.name}</span>
                  <span className="max-w-56 truncate text-xs text-neutral-500" title={x.blocked.join(', ')}>{x.blocked.join(', ') || '사유 미기재'}</span>
                  <span className="text-right tabular-nums text-neutral-200">{won2(grossPayoutKrw(x, rates) ?? 0)}</span>
                </div>
              ))}
            </div>
          )}
        </Panel>

        <Panel title="크리에이터 매출 몫 상위" sub={`${labels.cur}, 계약 공급가를 지급액 비율로 나눈 몫${cb ? ', 계약일 기준' : ', 입금된 회차만'}`} action={<Link href={q({ tab: 'creators' })} className={MORE}>전체 <Arrow /></Link>}>
          <div className="space-y-2.5">
            {topCreators.map((c) => (
              <BarRow key={c.key} label={c.name} value={c.revenue} max={cMax} color={REV} aside={`지급 ${won2(c.paid)}`} href={q({ tab: 'creators', sel: c.key })} />
            ))}
            {!topCreators.length && <p className="text-sm text-neutral-500">이 기간에 매출 몫이 있는 크리에이터가 없습니다.</p>}
          </div>
        </Panel>

        <Panel title={<span className="inline-flex items-center gap-1">담당자별 계약<Info text={FX_NOTE} /></span>} sub={`${labels.cur}, 계약일 기준 공급가와 마진율, 여러 명이 맡은 계약은 n분의 1, 마진율은 원가 확정 계약만`} action={<Link href={q({ tab: 'owners' })} className={MORE}>전체 <Arrow /></Link>}>
          <div className="space-y-2.5">
            {topOwners.map((o) => (
              <BarRow key={o.owner} label={o.owner} value={o.supply} max={oMax} color={REV} aside={`${cnt(o.count)}건, ${ownerRate(oSure.get(o.owner)?.rate)}`} />
            ))}
            {!topOwners.length && <p className="text-sm text-neutral-500">이 기간에 공급가가 있는 계약이 없습니다.</p>}
          </div>
          {(year == null || year < 2026) && <p className="text-xs text-amber-200/90">{OWNER_GAP}</p>}
        </Panel>
      </div>

      <details className="rounded-xl border border-neutral-800 bg-neutral-900 p-4">
        <summary className="cursor-pointer text-sm text-neutral-300">월별 표로 보기 ({year == null ? labels.cur : `${year}년`})</summary>
        <div className="mt-4">
          <Table head={['월', cb ? '매출(계약)' : '매출(입금)', ...monthCurs.map((k) => `${CUR_NAME[k]} 매출`), cb ? '정산(계약)' : '정산(송금)', flowNames.net, '매출 누적', '정산 누적', `${flowNames.net} 누적`]}>
            {model.monthly.map((r) => {
              accRev += r.revenue
              accSet += r.settled
              return (
                <tr key={r.month}>
                  <td className={tdl}>{r.month}</td>
                  <Money n={r.revenue} />
                  {monthCurs.map((k) => <Money key={k} n={r.revenueByCur[k] ?? 0} />)}
                  <Money n={r.settled} />
                  <Money n={r.revenue - r.settled} />
                  <Money n={accRev} />
                  <Money n={accSet} />
                  <Money n={accRev - accSet} />
                </tr>
              )
            })}
          </Table>
        </div>
      </details>
    </div>
  )
}

/** contracts를 넘기면 계약 코드(계약 탭 링크), 계약월, 브랜드 칸을 앞에 붙이고 계약월 최근순으로 정렬. 계약 상세에서는 이미 한 계약이라 넘기지 않음 */
function PayoutTable({ payouts, rates }: { payouts: Payout[]; rates: Rates }) {
  return (
    <Table head={['지급 ID', '이름', '상태', '지급액', '원화', '송금일', '막힌 사유']} left={2}>
      {payouts.map((p) => (
        <tr key={p.id} className={isDead(p) ? 'text-neutral-500' : ''}>
          <td className={tdl}>{p.pid ?? '-'}</td>
          <td className={tdl}>{p.name}</td>
          <td className={td}>{p.status}{isDead(p) && <span className="block text-xs">원가 제외</span>}</td>
          <td className={td}>{orig(p)}</td>
          <td className={td}>{won(payoutKrw(p, rates))}{p.krwBilled != null ? ' (청구액)' : ''}</td>
          <td className={td}>{p.sentDate ?? '-'}</td>
          <td className={td}>{p.blocked.join(', ') || '-'}</td>
        </tr>
      ))}
    </Table>
  )
}

type Line = Model['creators'][number]['lines'][number]

/** 크리에이터 상세: 지급 행마다 매출 몫, 원가, 마진. 흐린 행은 지급 기준일이 기간 밖이라 정산 합계에서 빠지고 몫만 듦 */
function CreatorLines({ lines, flags, q }: { lines: Line[]; flags: Map<string, CostFlag>; q?: (o: Partial<Search>) => string }) {
  const ym = (x: Line) => (x.c && contractDay(x.c)?.slice(0, 7)) ?? ''
  const rows = [...lines].sort((a, b) => ym(b).localeCompare(ym(a)) || (b.p.pid ?? 0) - (a.p.pid ?? 0))
  const sum = (f: (x: Line) => number) => rows.reduce((a, x) => a + f(x), 0)
  const paid = sum((x) => (x.inP ? x.krw : 0))
  const rev = sum((x) => x.share)
  const cost = sum((x) => x.cost)
  return (
    <Table head={['계약', '계약월', '브랜드', '지급 ID', '상태', '지급액', '원화', '매출 몫', '원가', '마진', '송금일', '막힌 사유']} left={4}
      foot={<tr><td className={tdl} colSpan={6}>합계</td><td className={td}>{won(paid)}</td><td className={td}>{won(rev)}</td><td className={td}>{won(cost)}</td><td className={td}>{won(rev - cost)}</td><td className={td} colSpan={2} /></tr>}>
      {rows.map((x) => {
        const on = !!x.c && !x.why
        return (
          <tr key={x.p.id} className={x.inP ? '' : 'text-neutral-500'}>
            <td className={`${tdl} whitespace-nowrap`}>{x.c ? <><CodeLink c={x.c} q={q} /><CostNote f={flags.get(x.c.id) ?? null} left /></> : <span className="text-neutral-500">{x.p.notContract ? '계약 아님' : '연결 없음'}</span>}</td>
            <td className={`${tdl} whitespace-nowrap`}>{ym(x) || '-'}</td>
            <td className={tdl}>{x.c ? x.c.brand || x.c.corp : '-'}</td>
            <td className={tdl}>{x.p.pid ?? '-'}</td>
            <td className={td}>{x.p.status}</td>
            <td className={td}>{orig(x.p)}</td>
            <td className={td} title={x.inP ? undefined : '지급 기준일이 기간 밖이라 정산 합계에서 빠짐'}>{won(x.krw)}{x.p.krwBilled != null ? ' (청구액)' : ''}</td>
            <td className={td}>{on ? won(x.share) : <span className="text-neutral-500">{x.why ?? '-'}</span>}</td>
            <td className={td}>{on ? won(x.cost) : '-'}</td>
            <td className={td}>{on ? won(x.share - x.cost) : '-'}</td>
            <td className={td}>{x.p.sentDate ?? '-'}</td>
            <td className={td}>{x.p.blocked.join(', ') || '-'}</td>
          </tr>
        )
      })}
    </Table>
  )
}

// 담당 칸: 정담당 전체 이름이 여럿이면 칸이 넓어져 표 오른쪽 칸이 화면 밖으로 밀림(261126 캡처). 최대 폭 안에서 이름 사이로 줄바꿈
const Owner = ({ names }: { names: string[] }) => <span className="inline-block max-w-[8rem] whitespace-normal break-keep">{names.join(', ')}</span>

// 계약 코드: 좁은 칸에서 앞쪽만 줄이고 끝 일련번호(-001)는 늘 보임(같은 법인 계약끼리 구별)
const Code = ({ code }: { code: string }) => {
  const [head, tail] = /^(.*)(-[^-]+)$/.exec(code)?.slice(1) ?? [code, '']
  return <><span className="min-w-0 truncate">{head}</span><span className="shrink-0">{tail}</span></>
}

/** 입금 예정일이 지난 매출채권 회차(부가세 포함, 일부 입금 뺀 남은 금액, 기간과 무관). 개요 카드에서 넘어온 안건 탭(st=overdue)과 미수 탭이 같이 씀.
 * all이면 지난 것만이 아니라 매출채권 전체(개요 「매출채권」 카드 잔액과 같은 회차, 안건 탭 st=receivable).
 * noDue(미수 탭)면 예정일 없는 회차도 표 맨 아래에(미수 탭만 보는 계정이 볼 길이 없어서). 머리 건수, 금액은 지난 회차만 */
function OverdueTable({ model, today, allHref, bankError, all, noDue }: { model: Model; today: string; allHref?: string; bankError?: string | null; all?: boolean; noDue?: boolean }) {
    const late = all ? model.receivables.open : model.receivables.open.filter((x) => (x.due ? x.due < today : noDue)).sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999'))
    const head = all ? late : late.filter((x) => x.due), nd = late.filter((x) => !all && !x.due)
    const days = (due: string) => Math.round((Date.parse(today) - Date.parse(due)) / 86_400_000)
    const overN = late.filter((x) => x.due && x.due < today).length
    const dayText = (due: string | null) => (!due ? '예정일 없음' : days(due) > 0 ? `${days(due)}일 지남` : days(due) < 0 ? `${-days(due)}일 남음` : '오늘')
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-neutral-200">{all ? `매출채권 ${late.length}건(예정일 지남 ${overN}건)` : `입금 예정일이 지난 매출채권 ${head.length}건`}, {won2(head.reduce((a, x) => a + x.krw, 0))}{nd.length > 0 && `, 예정일 없는 회차 ${nd.length}건 ${won2(nd.reduce((a, x) => a + x.krw, 0))}은 표 맨 아래`} <span className="text-xs text-neutral-500">부가세 포함, 일부 입금 뺀 남은 금액, 오늘 {today}</span></span>
          {allHref && <Link href={allHref} className="text-xs text-neutral-400 hover:text-neutral-200">전체 안건 보기</Link>}
        </div>
        <Table head={['코드', '브랜드', '담당자', '입금 예정일', all ? '예정일까지' : '지난 날수', '남은 금액']} left={2} tall>
          {late.map((x, i) => (
            <tr key={`${x.c.id}-${i}`}>
              <td className={tdl}>
                {x.c.source === 'sheet'
                  ? <span title={x.c.code}>{x.c.code} <span className="rounded bg-neutral-800 px-1 text-[10px] text-neutral-400">시트</span></span>
                  : <a href={`https://www.notion.so/${x.c.id.replace(/-/g, '')}`} target="_blank" className={LINK} title={`${x.c.code} (노션 열기)`}>{x.c.code}</a>}
                {/* 좁은 화면: 끝의 지난 날수, 남은 금액 칸이 첫 화면 밖이라 코드 아래에 같은 값 */}
                <span className="block text-xs text-neutral-400 sm:hidden"><span className={x.due && days(x.due) > 0 ? 'text-red-400' : ''}>{all || !x.due ? dayText(x.due) : `${days(x.due)}일 지남`}</span>, {won2(x.krw)}</span>
              </td>
              <td className={tdl}>{x.c.brand || x.c.corp}{x.label ? ` ${x.label}` : ''}{bankError && x.label === '부가세(고객사)' && <span className="text-amber-200/90"> 원장 없어 확인 불가</span>}{x.bankPaid ? <span className="block text-xs text-neutral-500">일부 입금 뒤 남은 금액</span> : null}</td>
              <td className={td}><Owner names={ownersOf(x.c, model.alias, model.dealOwner)} /></td>
              <td className={td}>{x.due ?? '-'}{x.c.dueGuess && x.due && x.due >= today && <span className="text-xs text-neutral-500"> (임의)</span>}</td>
              {all
                ? <td data-sort={x.due ? days(x.due) : ''} className={`${td} ${x.due && days(x.due) > 0 ? 'font-semibold text-red-400' : ''}`}>{dayText(x.due)}</td>
                : <td className={`${td} ${x.due ? 'font-semibold text-red-400' : ''}`}>{x.due ? `${days(x.due)}일` : '예정일 없음'}</td>}
              <td className={td} title={won(x.krw)} data-sort={x.krw}>{won2(x.krw)}</td>
            </tr>
          ))}
        </Table>
      </div>
    )
}

// 원가 덜 붙음 표시(계약 단위, model costFlag). n: 크리에이터 행에서 걸린 계약 수
const COST_TIP = {
  missing: `고객 입금과 마지막 입금분 송금 회차가 끝났는데 마진율이 ${HIGH_MARGIN * 100}%(체험단 ${HIGH_MARGIN_TRIAL * 100}%) 이상이거나, 지급 합계가 계약 DB 「예상 원가(원)」의 90% 미만인 계약입니다. 빠진 지급 행이 없는지 확인하세요.`,
  pending: '마진율이 높지만 고객 입금 전이거나 마지막 입금분 송금 회차 전이라, 크리에이터 송금 신청이 아직 들어오지 않았을 수 있는 계약입니다.',
}
/** 계약 코드: 노션 계약 페이지(새 탭). 노션에 없는 시트 계약만 안건 탭 */
function CodeLink({ c, q }: { c: Contract; q?: (o: Partial<Search>) => string }) {
  const cls = 'underline decoration-neutral-700 underline-offset-2 hover:text-neutral-200'
  if (c.source !== 'sheet') return <a href={notion(c.id)} target="_blank" className={cls} title={`${c.code} (노션 열기)`}>{c.code}</a>
  return q ? <Link href={q({ tab: 'contracts', y: 'all', m: undefined, sel: c.id })} className={cls}>{c.code}</Link> : <>{c.code}</>
}

function CostNote({ f, n, left, icon }: { f: CostFlag; n?: number; left?: boolean; icon?: boolean }) {
  if (!f) return null
  // icon: 한 줄 표 칸 안에서 글 대신 색 ⓘ만(누락 의심 주황, 미확정 회색), 설명은 말풍선 첫 줄
  if (icon) return <span className="ml-1"><Info text={`${f === 'missing' ? '원가 누락 의심' : '원가 미확정'}${n ? ` 계약 ${n}건` : ''}\n${COST_TIP[f]}`} align="right" tone={f === 'missing' ? 'text-amber-400' : 'text-neutral-500'} /></span>
  return (
    <span className={`flex items-center gap-1 text-xs ${left ? '' : 'justify-end ml-auto max-w-[7rem] whitespace-normal break-keep '}${f === 'missing' ? 'text-amber-400' : 'text-neutral-500'}`}>
      {f === 'missing' ? '원가 누락 의심' : '원가 미확정'}{n ? ` 계약 ${n}건` : ''}<Info text={COST_TIP[f]} align={left ? 'left' : 'right'} />
    </span>
  )
}

function Contracts({ model, rates, sel, q, f, s = '-day', o, st, today, board }: { model: Model; rates: Rates; sel?: string; q: (o: Partial<Search>) => string; f?: string; s?: string; o?: string; st?: string; today: string; board: Set<string> }) {
  // st=overdue: 개요 「입금 예정일이 지난 매출채권」 카드와 같은 회차만
  if (st === 'overdue') return <OverdueTable model={model} today={today} allHref={q({ st: undefined })} />
  // st=receivable: 개요 「매출채권」 카드 잔액을 이루는 회차 전체
  if (st === 'receivable') return <OverdueTable model={model} today={today} all allHref={q({ st: undefined })} />
  const picked = model.contracts.find((x) => x.c.id === sel)
  // st=cost: 기준 탭 「원가 누락 의심」 계약만
  // st=voucher: 계약 DB 「수출바우처」 칸에 값이 있는 계약만, st=done: 완료(isDone)
  const all = st === 'cost' ? model.contracts.filter((x) => x.costFlag === 'missing') : st === 'nolink' ? model.contracts.filter(noLinkPaid) : st === 'voucher' ? model.contracts.filter((x) => x.c.voucher) : st === 'done' ? model.contracts.filter((x) => isDone(x, board)) : model.contracts
  // 담당자 칸, 검색, 정렬, o 필터 모두 같은 담당(주간 잡 정담당 우선, ownersOf)
  const who = (x: (typeof all)[number]) => ownersOf(x.c, model.alias, model.dealOwner)
  const pool = o ? all.filter((x) => who(x).includes(o)) : all
  const rows = sortRows(pool.filter((x) => hit(f, x.c.code, x.c.brand, x.c.corp, who(x).join(', '))), s, {
    code: (x) => x.c.code, brand: (x) => x.c.brand || x.c.corp, owner: (x) => who(x).join(', '), day: (x) => x.day,
    supply: (x) => x.supply, received: (x) => x.supply == null ? null : x.received, due: (x) => x.due, overdue: (x) => (x.c.twikr ? null : x.overdue), cost: (x) => x.c.source === 'sheet' ? null : x.cost, margin: (x) => x.margin,
  })
  // 수출바우처 보기만 표 맨 아래 합계 행. 마진율은 마진이 잡힌 계약의 공급가로 나눔
  const sum = (k: (x: (typeof rows)[number]) => number) => rows.reduce((a, x) => a + k(x), 0)
  const tot = st !== 'voucher' ? null : (() => {
    const supply = sum((x) => x.supply ?? 0), received = sum((x) => (x.supply == null ? 0 : x.received ?? 0)), cost = sum((x) => (x.c.source === 'sheet' ? 0 : x.cost ?? 0))
    const margin = sum((x) => x.margin ?? 0), marginSupply = sum((x) => (x.margin != null ? x.supply ?? 0 : 0)), withMargin = sum((x) => (x.margin != null ? 1 : 0))
    return (
      <tr className="font-semibold">
        <td className={tdl} colSpan={4}>합계 {rows.length}건</td>
        <td className={td} title={won(supply)}>{won2(supply)}</td>
        <td className={td} title={won(received)}>{won2(received)}</td>
        <td className={td} colSpan={2} />
        <td className={td} title={won(cost)}>{won2(cost)}</td>
        <td className={td} title={won(margin)}>{won2(margin)}<span className="block text-xs font-normal text-neutral-500">{pct(marginSupply ? margin / marginSupply : null)}{withMargin < rows.length ? `, 마진 있는 ${withMargin}건 기준` : ''}</span></td>
        <td className={td} />
      </tr>
    )
  })()
  return (
    <div className="space-y-4">
      {picked && (
        <div className="space-y-3 rounded-xl border border-sky-900 bg-neutral-900 p-4">
          <div className="flex items-start justify-between gap-3">
            <p className="text-sm text-neutral-200">
              {picked.c.code}, 공급가 {won(picked.supply)}, 변동비 {picked.c.source === 'sheet' || (picked.margin == null && !picked.cost) ? '-' : won(picked.cost)}, 마진 {won(picked.margin)} ({pct(picked.rate)})
            </p>
            <Link href={q({ sel: undefined })} className="shrink-0 text-xs text-neutral-400 hover:text-neutral-200">닫기 ✕</Link>
          </div>
          {picked.payouts.length ? <PayoutTable payouts={picked.payouts} rates={rates} /> : <p className="text-xs text-neutral-500">이 계약에 연결된 지급 행이 없습니다.</p>}
        </div>
      )}
      {o && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link href={q({ tab: 'owners' })} className={`text-sm ${LINK}`}>← 담당자 목록</Link>
          <span className="text-sm text-neutral-200">담당 {o} 안건 <span className="text-xs text-neutral-500">공동 담당 계약은 전액으로 보입니다(담당자 표는 n분의 1)</span></span>
          <Link href={q({ o: undefined })} className="text-xs text-neutral-400 hover:text-neutral-200">전체 안건 보기</Link>
        </div>
      )}
      {(st === 'cost' || st === 'nolink') && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="text-sm text-amber-400">{st === 'cost' ? '원가 누락 의심 계약만 보는 중' : '입금은 됐는데 크리에이터 지급이 연결되지 않은 계약만 보는 중(계약 단위 마진에서 빠짐)'}</span>
          <Link href={q({ st: undefined })} className="text-xs text-neutral-400 hover:text-neutral-200">전체 안건 보기</Link>
        </div>
      )}
      {/* pin: 표 상자 안 스크롤 없이 페이지(main) 전체가 스크롤, 머리글은 페이지 위에 붙음(인혁 261215 「전체 페이지가 되어야」) */}
      {/* 정산 마스터와 같은 모양(인혁 261215 「/admin/payouts 요래야」): 패널 카드 안 표, 칸 폭 고정, 행은 한 줄(넘치면 말줄임, 설명은 ⓘ와 마우스 올림) */}
      <Panel title={`안건 (${rows.length}건)`} sub="노션 계약 DB 계약마다 공급가, 입금, 변동비(연결된 지급 합), 마진입니다. 코드를 누르면 노션 계약 페이지, 변동비를 누르면 지급 행이 열립니다" action={<SearchBox q={q} f={f} n={rows.length} total={pool.length} placeholder="코드, 브랜드, 법인, 담당자" />}>
      <Table head={['코드', '브랜드', '담당자', '계약일', '공급가', '입금', '입금 예정일', '지난 날수', '변동비', '마진', '계약서']} left={2} pin foot={tot}
        cols={['auto', '8.5rem', '6.5rem', '5.75rem', '6.25rem', '6.25rem', '6.25rem', '4.75rem', '5.25rem', '8.5rem', '3.25rem']}
        sort={{ keys: ['code', 'brand', 'owner', 'day', 'supply', 'received', 'due', 'overdue', 'cost', 'margin', null], cur: s, href: (k) => q({ s: k }) }}>
        {rows.map((x) => (
          <tr key={x.c.id} className={x.c.id === sel ? 'bg-sky-950/40' : (x.margin ?? 0) < 0 ? 'bg-red-950/50' : ''}>
            {/* 고정 첫 칸은 공용 표가 바탕색을 칠해 행 색조가 가려짐: 같은 색을 바탕 위에 섞어 덮음 */}
            <td className={`${tdl}${x.c.id === sel ? ' bg-[color-mix(in_oklab,var(--color-sky-950)_40%,var(--color-neutral-900))]!' : (x.margin ?? 0) < 0 ? ' bg-[color-mix(in_oklab,var(--color-red-950)_50%,var(--color-neutral-900))]!' : ''}`}>
              <span className="flex min-w-0 items-center gap-1">
                {x.c.source === 'sheet'
                  ? <Link href={q({ sel: x.c.id })} className={`flex min-w-0 ${LINK}`} title={x.c.code}><Code code={x.c.code} /></Link>
                  : <a href={`https://www.notion.so/${x.c.id.replace(/-/g, '')}`} target="_blank" className={`flex min-w-0 ${LINK}`} title={`${x.c.code} (노션 열기)`}><Code code={x.c.code} /></a>}
                {x.c.source === 'sheet' && <span className="inline-flex shrink-0 items-center gap-0.5"><span className="rounded bg-neutral-800 px-1 text-[10px] text-neutral-400">시트</span><Info text="노션 계약 DB에 없어 운영 대시보드 시트에서 읽은 계약" /></span>}
              </span>
            </td>
            <td className={tdl}>
              <span className="block truncate" title={x.c.brand || x.c.corp}>{x.c.brand || x.c.corp}</span>
            </td>
            <td className={td}><span className="block truncate" title={who(x).join(', ')}>{who(x).join(', ')}</span></td>
            <td className={td}>{x.day ?? '-'}</td>
            <td className={td} title={won(x.supply)}>{x.supply == null ? '-' : won2(x.supply)}
              {x.c.supplyKrw == null && x.c.supplyJpy != null && <span className="text-xs text-neutral-500"> 엔화</span>}</td>
            <td className={td} title={won(x.received)}>{x.supply == null ? '-' : `${won2(x.received)}${x.estimated ? ' (어림)' : ''}`}</td>
            <td className={td}>{x.open ? (x.due ?? <span className="text-neutral-500">예정일 없음</span>) : '-'}</td>
            <td className={`${td}${x.overdue && !x.c.twikr ? ' font-semibold text-red-400' : ''}`}>{!x.overdue ? '-' : x.c.twikr ? <span className="text-neutral-500">트위커 수금</span> : `${x.overdue}일`}</td>
            <td className={td} title={x.c.source === 'sheet' ? '지급 연결 전(시트 계약)' : x.margin == null && !x.cost ? undefined : won(x.cost)}>{x.c.source === 'sheet' ? '-' : <Link href={q({ sel: x.c.id })} className={LINK}>{x.margin == null && !x.cost ? '-' : won2(x.cost)}</Link>}</td>
            <td className={`${td}${(x.margin ?? 0) < 0 ? ' font-semibold text-red-400' : ''}`} title={x.c.source === 'sheet' ? '지급 연결 전(시트 계약)' : won(x.margin)}>
              {/* 한 줄: 마진 옆에 마진율, 마진이 없으면 사유만. 원가 덜 붙음은 색 ⓘ */}
              {x.margin != null ? <>{won2(x.margin)}<span className="text-xs text-neutral-500"> {pct(x.rate)}</span></> : x.c.source !== 'sheet' && x.supply != null ? <span className="text-xs text-neutral-500">지급 연결 없음</span> : '-'}
              <CostNote f={x.costFlag} icon />
            </td>
            <td className={td}>{x.c.link ? <a href={x.c.link} target="_blank" className={LINK}>열기</a> : <span className="text-neutral-600">-</span>}</td>
          </tr>
        ))}
      </Table>
      {/* 각주 열 줄이 표 높이를 깎아 7줄만 보이던 것(인혁 261215): 크리에이터 탭처럼 접음 */}
      <details className="text-xs text-neutral-500">
        <summary className="cursor-pointer select-none text-neutral-400 hover:text-neutral-200">칸 읽는 법</summary>
        <div className="mt-1">
      <Notes items={[
        '입금 예정일: 아직 받지 않은 회차의 가장 이른 정산일입니다.',
        '지난 날수: 입금 예정일에서 오늘까지 지난 날수입니다.',
        '트위커 공급 계약은 트위커 계좌로 받아 미수가 아니라서 「트위커 수금」으로 보입니다.',
        '변동비: 연결된 지급 합계입니다. 종결, 해제 금지 보류는 뺍니다.',
        '마진 아래 숫자는 마진율이고, 마진이 마이너스인 계약은 빨간 줄입니다.',
        '코드를 누르면 노션 계약 페이지, 변동비를 누르면 지급 행이 열립니다.',
        '금액에 마우스를 올리면 원 단위가 보입니다.',
        '공급가, 입금은 부가세 제외이고, 입금은 고른 기간과 무관한 누적입니다.',
        '기간은 계약일(없으면 시작일, 첫 입금일)로 고르고, 현금 기준, 계약일 기준 선택과 무관합니다.',
        FX_NOTE,
      ]} />
        </div>
      </details>
      </Panel>
    </div>
  )
}

// 크리에이터 월별: 첫 달부터 마지막 달까지 빈 달도 0으로 채움(건너뛴 달이 붙어 보이지 않게), 안건 수는 보조축 선
function creatorFlow(months: Model['creators'][number]['months']): FlowPoint[] {
  const by = new Map(months.map((m) => [m.month, m]))
  const ms = months.map((m) => m.month).sort()
  if (!ms.length) return []
  const oneYear = ms[0].slice(0, 4) === ms[ms.length - 1].slice(0, 4)
  const out: FlowPoint[] = []
  for (let [y, m] = ms[0].split('-').map(Number), last = ms[ms.length - 1]; ; m === 12 ? (y++, (m = 1)) : m++) {
    const key = `${y}-${String(m).padStart(2, '0')}`
    const x = by.get(key)
    out.push({ label: oneYear ? `${m}월` : `${String(y).slice(2)}.${m}`, in: x?.revenue ?? 0, out: x?.paid ?? 0, net: null, count: x?.keys.length ?? 0 })
    if (key === last) return out
  }
}

/** 인스타 URL을 @핸들 링크로. 여러 계정이면 모두 */
function Insta({ urls }: { urls?: Set<string> }) {
  if (!urls?.size) return <span className="text-neutral-600">-</span>
  return (
    <span className="inline-flex flex-wrap gap-x-2 text-sm font-normal">
      {[...urls].map((u) => (
        <a key={u} href={u} target="_blank" className="whitespace-nowrap text-neutral-400 hover:text-neutral-100 hover:underline">
          @{igHandle(u)}
        </a>
      ))}
    </span>
  )
}

// 크리에이터 표 머리글 설명. 기간은 buildModel의 payoutDay 기준이라 발생, 현금 전환이 표 숫자를 바꾸지 않음
const CREATOR_PERIOD = '기간은 지급 기준일(송금일, 없으면 요청일, 없으면 계약일)로 고르며 현금 기준, 계약일 기준 전환과 무관합니다.'
const CREATOR_TIPS = [
  '지급내역의 크리에이터 이름. 누르면 이 사람만 보는 화면',
  '이 사람 지급 행에 쓰인 통화. 금액은 모두 원화 환산',
  `계약 공급가 × 이 사람 정산금 ÷ 그 계약 정산금 합(지급내역 「매출 단가」가 있는 행은 그 값). 계약 연결 없는 지급은 0. 현금 기준이면 고객사가 입금한 회차만 입금일로 기간을 고르고(입금 전 몫은 빠짐, 개요 매출과 같은 기준), 계약일 기준이면 계약일자(없으면 시작일, 첫 입금일)로 고릅니다(계약일 환율, 개요 계약일 기준 매출과 같은 기준).`,
  '매출 몫이 있는 계약 수',
  '매출 몫 ÷ 매출 건수',
  `이 매출 몫에 대응하는 이 사람 지급. 매출 몫이 있는 계약에 연결된 지급(상태 무관, 보류 포함. 종결 행과 비고 맨 윗줄에 「보류 해제 금지」 등이 적힌 중복, 반송 보류는 빠짐). 현금 기준이면 고객사가 입금한 비율만큼만 들어가고, 입금 전 회차 몫의 지급은 그 입금이 들어올 때 매출 몫과 함께 잡힙니다. 공급가 0원 계약(순수 RS 등 입금이 없는 계약)의 지급은 송금한 달에 원가로 들어갑니다. 계약 연결 없는 지급은 빠짐. 매출 몫 − 원가 = 마진`,
  '매출 몫 − 원가. 현금 기준이면 계약 마진과 같은 기준이고, 계약일 기준이면 매출 몫이 계약일 환율이라 엔화 계약은 안건 탭 계약 마진(입금일 환율)과 환율 차이만큼 다릅니다',
  '마진 ÷ 매출 건수',
  '마진 ÷ 매출 몫. 매출 몫이 정산금 비중이라 한 계약의 참여자는 모두 그 계약 마진율과 같음. 높으면 그 계약에 연결된 지급이 빠졌는지 확인',
  `이 사람 지급 행 금액 합. 상태 무관(송금 완료, 진행 중, 보류 모두, 종결 행은 빠짐). 지급 현황용이라 마진 계산에는 원가 칸을 씁니다. ${CREATOR_PERIOD} 부가세 제외(정산 마스터는 부가세 포함).`,
  '지급 행 수(한 계약에 행이 여러 개면 여러 건)',
  '정산 합계 ÷ 정산 건수',
  '상태가 송금 완료인 지급 합. 부가세 제외(정산 마스터는 부가세 포함)',
  '상태가 송금 가능, 모인 접수, 원화 이체 대기인 지급 합. 부가세 제외',
  '상태가 대기(송금 신청 전)이거나 보류인 지급 합(그 밖의 상태 포함). 부가세 제외',
]

// pinned: 크리에이터 탭 전용 역할(lib/admin-gate.ts PINNED). 다른 탭, 정산 마스터로 가는 링크는 못 들어가니 숨김
function Creators({ model, rates, all, contracts, ig, igError, today, sel, q, f, s = '-revenue', basis, isThin, pinned }: { pinned?: boolean; model: Model; rates: Rates; all: Payout[]; contracts: Contract[]; ig: Record<string, string>; igError: string | null; today: string; sel?: string; q: (o: Partial<Search>) => string; f?: string; s?: string; basis: Basis; isThin: (month: string) => boolean }) {
  // sel: 크리에이터 키(수취인 id, 없으면 이름). 이름으로 온 옛 링크는 대표 이름과 다른 이름으로 한 번 더 찾음
  const picked = sel ? (model.creators.find((x) => x.key === sel) ?? model.creators.find((x) => x.name === sel || x.aliases.includes(sel))) : undefined
  // 지급 행의 크리에이터 관계로 이름별 인스타 URL(기간과 무관하게 전체 행)
  const igs = new Map<string, Set<string>>()
  for (const p of all) for (const id of p.creatorIds ?? []) if (ig[id]) igs.set(creatorKey(p), (igs.get(creatorKey(p)) ?? new Set()).add(ig[id]))
  // 매출 몫이 0이어도 공급가 0원 계약(순수 RS)에 걸린 지급이 있으면 원가와 마진을 보임(261113 감사 #16: 매출 몫 없는 크리에이터의 원가가 합계에서 빠짐)
  const margin = (x: Model['creators'][number]) => (x.revenue || x.linkedPaid ? x.revenue - x.linkedPaid : null)
  const cost = (x: Model['creators'][number]) => (x.revenue || x.linkedPaid ? x.linkedPaid : null) // 원가: 매출 몫에 대응하는 지급(매출 몫 − 원가 = 마진)
  const rate = (x: Model['creators'][number]) => (x.revenue ? (x.revenue - x.linkedPaid) / x.revenue : null)
  // 크리에이터 마진율이 높을 때만, 원인이 된 계약의 원가 표시(누락 의심 우선). 매출 단가가 없어 몫은 계약 마진율을 그대로 받으므로 판정은 계약에서
  const costOf = (x: Model['creators'][number]): CostFlag =>
    (rate(x) ?? 0) < HIGH_MARGIN ? null : x.shares.some((s) => s.flag === 'missing') ? 'missing' : x.shares.some((s) => s.flag === 'pending') ? 'pending' : null
  // 건당 평균: 매출, 마진은 매출 몫이 있는 계약 수로, 정산은 지급 행 수로 나눔
  const avgRevenue = (x: Model['creators'][number]) => (x.revenueCount ? x.revenue / x.revenueCount : null)
  const avgPaid = (x: Model['creators'][number]) => (x.paidCount ? x.paid / x.paidCount : null)
  const avgMargin = (x: Model['creators'][number]) => (x.revenueCount && x.revenue ? (x.revenue - x.linkedPaid) / x.revenueCount : null)
  const rows = sortRows(model.creators.filter((x) => hit(f?.replace(/^@/, ''), x.name, ...x.aliases, ...[...(igs.get(x.key) ?? [])].map(igHandle))), s, {
    name: (x) => x.name, revenue: (x) => x.revenue, revenueCount: (x) => x.revenueCount, paid: (x) => x.paid, paidCount: (x) => x.paidCount,
    cost, margin, rate, done: (x) => x.done, inFlight: (x) => x.inFlight, held: (x) => x.held, avgRevenue, avgPaid, avgMargin,
  })
  // 합계는 표에 보이는 행(검색 적용) 기준. 마진율 = 마진 합 ÷ 매출 몫 합(공급가 0원 계약 원가 포함)
  const tot = rows.reduce((a, x) => ({ revenue: a.revenue + x.revenue, paid: a.paid + x.paid, cost: a.cost + (cost(x) ?? 0), margin: a.margin + (margin(x) ?? 0), rn: a.rn + x.revenueCount, pn: a.pn + x.paidCount }), { revenue: 0, paid: 0, cost: 0, margin: 0, rn: 0, pn: 0 })
  const per = (v: number, n: number) => (n ? won2(v / n) : '-')
  const contractN = new Set(rows.flatMap((x) => x.shares.map((s) => s.c.id))).size // 매출 건수 합은 크리에이터와 계약 쌍이라 계약 수를 따로
  // 계약일 기준 마진 총액 카드 보조 표기: 개요 마진 타일과 같은 원가 확정 계약(isSure)의 몫만. 카드 값은 그대로
  const sureIds = basis === 'contract' ? new Set(model.contracts.filter((x) => isSure(x, isThin)).map((x) => x.c.id)) : null
  const sure = sureIds ? rows.flatMap((x) => x.shares).filter((x) => sureIds.has(x.c.id)) : []
  const sureRev = sure.reduce((a, x) => a + x.share, 0)
  // 이름을 누르면 목록 위 패널이 아니라 크리에이터 한 명만 보는 화면으로 바뀜
  if (picked)
    return (
      <div className="space-y-4">
        <div className="flex flex-wrap justify-between gap-3">
          <Link href={q({ sel: undefined })} className={`text-sm ${LINK}`}>← 크리에이터 목록</Link>
          {!pinned && <Link href={`/admin/payouts?sel=${encodeURIComponent(picked.key)}`} className="inline-flex items-center gap-1 whitespace-nowrap text-sm text-neutral-400 hover:text-neutral-200">정산 마스터에서 보기 <Arrow /></Link>}
        </div>
        <div className="space-y-3 rounded-xl border border-neutral-800 bg-neutral-900 p-4">
          <h2 className="text-base font-semibold text-neutral-50">{picked.name}{picked.aliases.length > 0 && <span className="ml-2 text-xs font-normal text-neutral-500">다른 이름 {picked.aliases.join(', ')}</span>} <Insta urls={igs.get(picked.key)} /></h2>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <Card label="매출 몫" value={won2(picked.revenue)} note={`${picked.revenueCount}건, 건당 평균 ${per(picked.revenue, picked.revenueCount)}${picked.currencies.length ? `, ${picked.currencies.join(', ')}` : ''}`} />
            <Card label="마진" value={won2(margin(picked) ?? 0)} note={`매출 몫 − 원가 ${won2(cost(picked) ?? 0)}, 건당 평균 ${per(margin(picked) ?? 0, picked.revenueCount)}`} />
            <Card label="마진율" value={pct(rate(picked))} note={costOf(picked) ? `${costOf(picked) === 'missing' ? '원가 누락 의심' : '원가 미확정'} 계약 ${picked.shares.filter((s) => s.flag === costOf(picked)).length}건` : '마진 ÷ 매출 몫'} />
            <Card label="정산 합계" value={won2(picked.paid)} note={`부가세 제외, 상태 무관 지급 ${picked.paidCount}행, 건당 평균 ${per(picked.paid, picked.paidCount)}`} />
            <Card label="송금 완료" value={won2(picked.done)} note={`부가세 제외, 진행 중 ${won2(picked.inFlight)}, 대기와 보류 ${won2(picked.held)}`} />
          </div>
          {picked.months.length > 0 && (
            <div className="space-y-2">
              <Legend items={[['매출 몫', REV], ['정산액', SET], ['안건 수(오른쪽 축)', NET_COLOR]]} />
              <p className="text-xs text-neutral-500">
                {basis === 'contract'
                  ? '계약일 기준: 매출 몫, 정산액 모두 계약 기준일의 달(계약 없는 지급은 송금일의 달)'
                  : '현금 기준: 매출 몫은 고객사가 입금한 회차의 달(선금, 잔금 나눔, 입금 전 몫은 빠짐), 정산액은 송금 완료 건의 송금일 달(없으면 송금 요청일)'}
                . 안건 수는 두 기준 모두 계약 기준일의 달. 매출 몫은 계약 공급가를 정산금 비중으로 나눈 값(지급내역 「매출 단가」가 있는 행은 그 값)
              </p>
              <CashflowChart data={creatorFlow(picked.months)} inColor={REV} outColor={SET} names={{ in: '매출 몫', out: '정산액', net: '', count: '안건 수' }} />
            </div>
          )}
          <h3 className="pt-2 text-sm font-semibold text-neutral-100">지급 행 <span className="ml-1 text-xs font-normal text-neutral-500">노션 지급내역 DB, 계약월 최근순. 매출 몫은 계약 공급가를 정산금 비중으로 나눈 몫(「매출 단가」가 있는 행은 그 값), 원가는 그 몫에 대응하는 지급. 합계 줄이 위 카드와 같음. 송금 처리는 {pinned ? '정산 마스터' : <Link href={`/admin/payouts?sel=${encodeURIComponent(picked.key)}`} className="underline hover:text-neutral-300">정산 마스터</Link>}에서</span></h3>
          <CreatorLines lines={picked.lines} flags={new Map(picked.shares.map((s) => [s.c.id, s.flag]))} q={pinned ? undefined : q} />
        </div>
      </div>
    )
  return (
    <div className="space-y-4">
      {sel && <p className="text-sm text-neutral-400">이 기간에는 고른 크리에이터의 지급, 매출 몫이 없습니다. <Link href={q({ y: 'all', m: undefined, sel })} className={LINK}>전체 기간에서 보기</Link></p>}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <Card label={f ? '매출 몫 합계 (검색 결과)' : '매출 몫 합계'} value={won2(tot.revenue)} note={`참여 ${tot.rn}건(계약 ${contractN}건), 참여당 평균 ${per(tot.revenue, tot.rn)}`} />
        <Card label={f ? '마진 총액 (검색 결과)' : '마진 총액'} value={won2(tot.margin)} note={`매출 몫 − 원가 ${won2(tot.cost)}, 마진율 ${pct(tot.revenue ? tot.margin / tot.revenue : null)}, 참여당 평균 ${per(tot.margin, tot.rn)}${sureIds ? `, 원가 확정 계약만 마진율 ${pct(sureRev ? sure.reduce((a, x) => a + x.share - x.paid, 0) / sureRev : null)}` : ''}`} />
        <Card label={f ? '정산 합계 (검색 결과)' : '정산 합계'} value={won2(tot.paid)} note={`상태 무관 지급 ${tot.pn}행, 건당 평균 ${per(tot.paid, tot.pn)}`} />
      </div>
      {/* 정산 마스터 「크리에이터별」과 같은 모양(인혁 261215): 패널 카드 안 표, 행은 한 줄 */}
      <Panel title={`크리에이터별 (${rows.length}명)`} sub="매출 몫은 계약 공급가를 정산금 비중으로 나눈 몫이고, 매출 몫 − 원가 = 마진입니다. 이름을 누르면 그 크리에이터만 봅니다" action={<div className="flex flex-wrap items-center gap-3"><SearchBox q={q} f={f} n={rows.length} total={model.creators.length} placeholder="크리에이터 이름, 인스타 아이디" />{!pinned && <Link href="/admin/payouts" className={MORE}>정산 마스터에서 보기 <Arrow /></Link>}</div>}>
      <Table head={['이름, 인스타', '통화', '매출 몫', '매출 건수', '참여당 평균 매출', '원가', '마진', '참여당 평균 마진', '마진율', '정산 합계', '정산 건수', '건당 평균 정산', '송금 완료', '진행 중', '대기, 보류']} pin tips={CREATOR_TIPS}
        groups={[['', 2], ['수익성', 7], ['지급 현황', 6]]}
        sort={{ keys: ['name', null, 'revenue', 'revenueCount', 'avgRevenue', 'cost', 'margin', 'avgMargin', 'rate', 'paid', 'paidCount', 'avgPaid', 'done', 'inFlight', 'held'], cur: s, href: (k) => q({ s: k }) }}>
        {rows.map((x) => (
          <tr key={x.key}>
            <td className={tdl}>
              <Link href={q({ sel: x.key })} className={`block max-w-[10.5rem] truncate whitespace-nowrap ${LINK}`} title={x.name}>{x.name}</Link>
              {igs.get(x.key)?.size ? <span className="block max-w-[10.5rem] truncate text-xs"><Insta urls={igs.get(x.key)} /></span> : null}
            </td>
            <td className={td}>{x.currencies.join(', ') || '-'}</td>
            <Money n={x.revenue} />
            <td className={td}>{x.revenueCount}</td>
            <Money n={avgRevenue(x)} />
            <Money n={cost(x)} />
            <Money n={margin(x)} />
            <Money n={avgMargin(x)} />
            <td className={td}>{pct(rate(x))}<CostNote f={costOf(x)} n={x.shares.filter((s) => s.flag === costOf(x)).length} icon /></td>
            <Money n={x.paid} />
            <td className={td}>{x.paidCount}</td>
            <Money n={avgPaid(x)} />
            <Money n={x.done} />
            <Money n={x.inFlight} />
            <Money n={x.held} />
          </tr>
        ))}
      </Table>
      <details className="text-xs text-neutral-500">
        <summary className="cursor-pointer select-none text-neutral-400 hover:text-neutral-200">칸 읽는 법</summary>
        <div className="mt-1">
      <Notes items={[
        <>인스타: 지급 행의 크리에이터 관계로 크리에이터 리스트 「인스타」 칸을 읽습니다{igError ? ` (${igError})` : ''}.</>,
        '매출 몫: 계약 공급가를 정산금 비중으로 나눈 값입니다(지급내역 「매출 단가」가 있는 행은 그 값). 그래서 한 계약의 참여자는 모두 그 계약 마진율을 받습니다.',
        '수익성 묶음: 매출 몫 − 원가 = 마진입니다.',
        '지급 현황 묶음의 정산 합계는 상태와 관계없는 지급 합이라 원가와 다르고, 개요의 정산과도 합이 다릅니다.',
        '매출 몫과 마진의 기간: 현금 기준이면 고객사 입금일, 계약일 기준이면 계약일자(없으면 시작일, 첫 입금일)입니다. 개요 매출과 같은 기준입니다.',
        '크리에이터 지급이 없는 계약만큼 개요 매출보다 적습니다.',
        '정산 합계의 기간: 지급일(송금일, 없으면 요청일)입니다.',
        '계약 연결 없는 지급은 마진에서 빠집니다.',
        basis === 'contract'
          ? '개요 마진(계약 단위)은 원가 확정 계약만 셉니다(지급 덜 붙은 달, 원가 미확정, 원가 누락 의심, 수출바우처 제외). 그래서 이 표 마진과 합이 다릅니다.'
          : '개요 마진(현금)은 매출 − 정산(회사 전체)이라 이 표 마진과 합이 다릅니다.',
        ...(pinned ? [] : [<Link key="b" href={q({ tab: 'basis' })} className="text-neutral-400 underline hover:text-neutral-200">전체 기준은 기준 탭</Link>]),
      ]} />
        </div>
      </details>
      </Panel>
    </div>
  )
}

/** 담당자 마진율(원가 확정 계약만, ownerConfirmed). 확정 계약이 없으면 「원가 확정 계약 없음」 */
function ownerRate(r: number | null | undefined) {
  return r == null ? '원가 확정 계약 없음' : `마진율 ${pct(r)}`
}

// 2025 계약은 대부분 백필이라 원천 자료에 담당자가 없음(261113 감사: 2025년 공급가 83%가 담당자 없음)
const OWNER_GAP = '2025년까지의 계약은 대부분 담당자(정)가 비어 있어 「미배정」으로 잡힙니다.'
// 담당자별, 안건별 공급가는 회차 환율(ContractRow.supply)이라 개요 계약일 기준 매출(계약일 환율)과 다름
const FX_NOTE = '외화 계약 공급가는 입금된 회차는 입금일 환율, 입금 전 회차는 오늘 환율이라 개요의 계약일 기준 매출과 조금 다를 수 있습니다.'

function Owners({ model, q, s = '-supply', year, trend, sel, qt, src, rates, today, isThin, cur, goneOn }: { model: Model; q: (o: Partial<Search>) => string; s?: string; year: number | null; trend: FunnelTrend | null; sel?: string; qt?: string; src: Pick<FinanceData, 'contracts' | 'payouts'>; rates: Rates; today: string; isThin: (month: string) => boolean; cur: string; goneOn: (n: string) => string | null }) {
  const conf = ownerConfirmed(model.contracts, model.alias, model.dealOwner, isThin) // 마진, 마진율은 개요 마진 카드와 같은 원가 확정 계약만
  const sure = confirmedMargin(model.contracts, isThin) // 합계 줄: 담당자 줄 합(ownerConfirmed 합)과 같은 계약
  const tot = (k: 'count' | 'supply' | 'received' | 'cost') => model.owners.reduce((a, o) => a + o[k], 0)
  const tw = model.contracts.filter((x) => x.supply != null && x.c.twikr).length
  const people = Array.isArray(trend?.people?.months) && Array.isArray(trend?.people?.rows) ? trend!.people! : null
  const roster = opsRoster(people, today) // 운영 캐파, 매출 바텀업만(분기 한 장은 구성원 DB 그대로)
  const inPeople = (n: string) => !!people?.rows.some((r) => r.name === n)
  // 퇴사자(인혁 261214 16:00): 늘 보이되 맨 아래 「퇴사자」 묶음, 회색 줄에 퇴사일. 합계는 전체 그대로(줄 자리만 옮김)
  // 지급 연결도 「지급 없음」 계약도 없는 줄(rate null)의 변동비 0은 「원가 0」이 아니라 「모름」이라 「-」
  const costOf = (o: Model['owners'][number]) => (o.rate == null && !o.cost ? null : o.cost)
  const rows = sortRows(model.owners, s, {
    owner: (o) => o.owner, count: (o) => o.count, supply: (o) => o.supply, received: (o) => o.received, cost: costOf,
    margin: (o) => conf.get(o.owner)?.margin ?? null, rate: (o) => conf.get(o.owner)?.rate ?? null,
  })
  return (
    <div className="space-y-4">
      {!trend && <p className="rounded-lg border border-red-900 bg-red-950/40 px-4 py-2.5 text-xs text-red-400">추이 파일을 읽지 못해 운영 캐파, 매출 바텀업, 분기 한 장을 숨겼습니다. 담당자 표는 노션 「담당자(정)」 기준입니다.</p>}
      <Load people={roster} gen={trend?.generated_at} today={trend?.today} goneOn={goneOn} goal={trend?.goal} />
      <ReverseLive src={src} rates={rates} today={today} people={roster} ongoing={ongoingDeals(trend)} isThin={isThin} gen={trend?.generated_at} target={trend?.goal} />
      <Panel id="owners" title="담당자별 계약" sub={`${cur}, 계약일 기준(계약일자, 없으면 시작일, 없으면 첫 입금일), 여러 명이 맡은 계약은 n분의 1. 상단 기간 선택은 이 표에만 적용됩니다`}>
        {rows.length ? (
          <Table head={['담당자', '계약 수', '공급가', '입금액', '변동비', '마진', '마진율']} pin
            sort={{ keys: ['owner', 'count', 'supply', 'received', 'cost', 'margin', 'rate'], cur: s, href: (k) => `${q({ s: k, sel })}#owners` }}
            tips={[undefined, undefined, `계약 기준일이 고른 기간에 든 계약의 공급가(부가세 제외)입니다. ${FX_NOTE}`, '공급가 가운데 들어온 몫(부가세 제외)입니다. 노션 입금일이 있는 회차와 은행 원장 공급가 일부 입금을 셉니다. 입금일이 기간 밖이어도 셉니다. 트위커 공급 계약은 대금이 트위커 계좌로 가 입금일이 비어 있는 경우가 많습니다.', '연결된 크리에이터 지급 합계입니다. 송금 완료, 대기, 진행 중, 보류를 넣고 종결과 해제 금지 보류는 뺍니다. 마진을 세지 않는 계약의 지급도 들어 있습니다.', '개요의 구간별 마진율, 개요를 계약 기준으로 볼 때의 마진 타일과 같은 원가 확정 계약만 셉니다(공급가 − 연결 지급). 지급이 하나도 없는 계약, 원가 미확정, 누락 의심, 수출바우처, 지급이 덜 붙은 달(하이라키 지도가 「지급 덜 붙음」으로 표시한 달과 이번 달 이후)의 계약은 빠져서 공급가 − 변동비와 다릅니다. 「크리에이터 지급 없음」 계약은 원가 0으로 넣습니다.', '마진 ÷ 그 원가 확정 계약들의 공급가입니다. 원가 확정 계약이 없으면 「-」입니다.']}
            foot={<tr className="font-semibold"><td className={tdl}>합계</td><td className={td}>{cnt(tot('count'))}</td><Money n={tot('supply')} /><Money n={tot('received')} /><Money n={model.owners.some((o) => costOf(o) != null) ? tot('cost') : null} /><Money n={sure.n ? sure.margin : null} /><td className={td}>{pct(sure.rate)}</td></tr>}>
            {[...rows.filter((o) => !goneOn(o.owner)), ...rows.filter((o) => goneOn(o.owner))].map((o, i, xs) => (
              <Fragment key={o.owner}>
              {goneOn(o.owner) && !goneOn(xs[i - 1]?.owner ?? '') && <tr><td colSpan={7} className="pt-3 pb-1 text-xs font-semibold text-neutral-500">퇴사자</td></tr>}
              <tr className={`${o.owner === sel ? 'bg-neutral-800/60' : ''}${goneOn(o.owner) ? ' text-neutral-500' : ''}`}>
                <td className={`${tdl}${o.owner === sel ? ' bg-[color-mix(in_oklab,var(--color-neutral-800)_60%,var(--color-neutral-900))]!' : ''}`}>
                  {/* 사람 단면에 있는 이름은 분기 한 장으로, 없으면(주간 잡 전, 사람 단면에 없는 이름) 지금처럼 그 사람 안건 목록으로. 미배정은 분기 한 장에 계약이 안 보여 안건 목록으로(261208) */}
                  <Link href={o.owner !== '미배정' && inPeople(o.owner) ? `${q({ sel: o.owner })}#quarter` : q({ tab: 'contracts', o: o.owner })} className={goneOn(o.owner) ? 'text-neutral-500 underline-offset-2 hover:underline' : LINK}>{o.owner}{goneOn(o.owner) ? ` (퇴사 ${mdOf(goneOn(o.owner)!)})` : ''}</Link>
                </td>
                <td className={td}>{cnt(o.count)}</td>
                <Money n={o.supply} />
                <Money n={o.received} />
                <Money n={costOf(o)} />
                <Money n={conf.get(o.owner)?.margin ?? null} />
                <td className={td}>{pct(conf.get(o.owner)?.rate)}</td>
              </tr>
              </Fragment>
            ))}
          </Table>
        ) : <p className="text-sm text-neutral-500">이 기간에 공급가가 있는 계약이 없습니다.</p>}
        {(year == null || year < 2026) && <p className="text-xs text-amber-200/90">{OWNER_GAP}</p>}
        <Notes items={[
          Object.keys(model.dealOwner).length
            ? '주간 잡 안건별 정담당(운영보드 우선, 퇴사자 인계 반영) 기준입니다. 담당 표에 없는 계약은 노션 계약 DB 「담당자(정)」 기준입니다. 세일즈 담당자 칸은 아직 없습니다.'
            : '노션 계약 DB 「담당자(정)」 기준입니다. 세일즈 담당자 칸은 아직 없습니다.',
          Object.keys(model.dealOwner).length > 0 && '담당 표는 매일 아침(화~일 06:50, 월 07:00) 갱신해 그 뒤에 바뀐 운영보드 담당은 다음 날 아침에 반영됩니다.',
          '공급가가 없는 계약은 빠집니다.',
          '여러 명이 맡은 계약은 계약 수, 공급가, 입금액, 변동비, 마진을 정담당 n분의 1씩 나눕니다. 계약 수는 정수가 아니면 소수 한 자리입니다.',
          rows.length > 0 && (sure.n
            ? `마진, 마진율은 원가 확정 계약 ${sure.n}건(공급가의 ${pct(tot('supply') ? sure.supply / tot('supply') : null)})만 셉니다. 기준은 마진 칸 ⓘ에 있습니다.`
            : '이 기간에는 원가 확정 계약이 없어 마진, 마진율을 셈하지 않습니다.'),
          tw > 0 && `트위커 공급 계약 ${tw}건은 대금이 트위커 계좌로 가서 입금액이 잘 잡히지 않고, 지급이 연결되지 않으면 마진에서 빠집니다.${trend ? ' 아래 분기 한 장의 공헌이익은 트위커 정산 추정 원가를 넣어 셉니다.' : ''}`,
          people && '담당자 이름을 누르면 아래에 그 사람의 분기 한 장이 나옵니다. 미배정은 안건 목록으로 갑니다.',
        ]} />
      </Panel>
      {trend && <Quarter model={model} q={q} people={people} sel={sel} qt={qt} gen={trend.generated_at} goneOn={goneOn} />}
    </div>
  )
}

/** 리소스 역산(인혁 261130, 261130 시각화): 운영팀 동시 상한을 월 매출로 바꾼 값. 최근 9개월 계약의 공급가 구간 실적(resourceBands)으로
 *  ① 지금 실적과 월 최대 매출 막대 ② 수주 기준(300만 미만 35%, 인혁 261130 결정) 타일. 비포·애프터 비교는 인혁 261130 삭제 ③ 구간이 쓰는 몫과 남기는 몫(100% 막대) ④ 1명당 공헌이익 막대, 숫자 표는 접음. 261202: 이 패널은 지우고 ③④는 개요 탭 BandShare, 리소스와 담당 탭은 ReverseLive만 */
// 공급가 구간별 쓰는 몫과 남기는 몫, 1명당 공헌이익(최근 9개월 실적). 261202 리소스 역산에서 떼어 개요 탭으로(인혁 「과거 그 파트만 개요로」)
// fee: 수수료형(isFee) 계약 id. 고른 기간과 무관한 9개월 창이라 전체 기간 모델에서 뽑음. 이 카드에서만 빼고 리소스 역산(ReverseLive)은 그대로(인혁 261218)
function BandShare({ src, rates, today, isThin, fee }: { src: Pick<FinanceData, 'contracts' | 'payouts'>; rates: Rates; today: string; isThin: (month: string) => boolean; fee: Set<string> }) {
  const { from, to, bands, skipped } = resourceBands(src.contracts, src.payouts, rates, today, fee)
  const sum = (k: 'n' | 'heads' | 'supply' | 'cm') => bands.reduce((a, b) => a + b[k], 0)
  if (!sum('n')) return null
  // 9개월 창 안 지급 덜 붙은 달(ReverseLive와 같은 판정): 셈은 그대로 두고 sub에 밝힘
  const thinIn = [...new Set(src.contracts.map((c) => c.contractDate?.slice(0, 7)).filter((m): m is string => !!m && m >= from && m <= to))].filter(isThin).sort()
  const mix: [string, 'n' | 'heads' | 'supply' | 'cm'][] = [['안건 수', 'n'], ['크리에이터', 'heads'], ['매출', 'supply'], ['공헌이익', 'cm']] // 매출 줄(인혁 261204): 계약 공급가 합
  const cmMax = Math.max(...bands.map((b) => (b.heads ? b.cm / b.heads : 0)))
  return (
    <Panel id="band-share" title="공급가 구간별 실적" sub={`최근 9개월(${from} ~ ${to}) 계약 ${cnt(sum('n'))}건, 크리에이터 지급이 붙은 계약만${skipped ? `, 수수료형 ${cnt(skipped)}건 제외` : ''}${thinIn.length ? `. 이 가운데 ${monthSpan(thinIn)}은 하이라키 지도에서 지급이 덜 붙은 달이라 1명당 공헌이익이 실제보다 높게 나올 수 있습니다` : ''}`}>
      <div className="grid gap-6 lg:grid-cols-2">
        {/* ③ 구간이 쓰는 몫과 남기는 몫 */}
        <div className="space-y-3">
          <p className="text-sm text-neutral-300">구간별로 쓰는 몫과 남기는 몫</p>
          {mix.map(([k, f]) => {
            const t = sum(f)
            return (
              <div key={k} className="grid grid-cols-[5rem_1fr] items-center gap-3 text-xs">
                <span className="text-neutral-400">{k}</span>
                <span className="flex h-6 gap-0.5 overflow-hidden rounded">
                  {bands.map((b, i) => {
                    const p = t ? (100 * b[f]) / t : 0
                    return p > 0 && (
                      <span key={b.lo} className={`flex items-center justify-center ${BAND_TONE[i]} ${BAND_TEXT[i]}`} style={{ width: `${p}%` }} title={`${bandLabel(b)}: ${pct(p / 100)}`}>
                        {p >= 8 && `${Math.round(p)}%`}
                      </span>
                    )
                  })}
                </span>
              </div>
            )
          })}
          <div className="flex flex-wrap gap-x-4 gap-y-1 pl-[5.75rem] text-xs text-neutral-400">
            {bands.map((b, i) => (
              <span key={b.lo} className="flex items-center gap-1.5 whitespace-nowrap"><i className={`h-2.5 w-2.5 rounded-sm ${BAND_TONE[i]}`} />{bandLabel(b)}</span>
            ))}
          </div>
        </div>

        {/* ④ 크리에이터 한 명이 남기는 돈 */}
        <div className="space-y-3">
          <p className="text-sm text-neutral-300">크리에이터 1명당 공헌이익</p>
          {bands.map((b, i) => {
            const v = b.heads ? b.cm / b.heads : 0
            return (
              <div key={b.lo} className="grid grid-cols-[7rem_1fr_4.5rem] items-center gap-3 text-xs">
                <span className="text-neutral-400">{bandLabel(b)}</span>
                <span className="h-3 rounded-r bg-neutral-800/60">
                  <span className={`block h-3 rounded-r ${BAND_TONE[i]}`} style={{ width: `${cmMax ? Math.max(1, (100 * v) / cmMax) : 0}%` }} />
                </span>
                <span className="text-right tabular-nums text-neutral-200">{b.heads ? won2(v) : '-'}</span>
              </div>
            )
          })}
        </div>
      </div>
    </Panel>
  )
}

/** 막대 눈금 숫자 라벨: 위치(막대 폭 대비 %)가 LANE_GAP 안으로 가까우면 다른 줄로 엇갈림. 줄 순서는 위1, 위2, 아래1, 아래2(below 는 아래부터).
 *  ponytail: 폭을 재지 않고 % 간격으로만 판정, 좁은 화면(막대 약 300px)에서 숫자 4자가 안 겹치는 값 */
const LANE_GAP = 9
function laneMarks(ms: { p: number; text: string; cls: string; below?: boolean }[]) {
  const used: number[][] = [[], [], [], []] // 0 위1, 1 위2, 2 아래1, 3 아래2
  const placed = [...ms].sort((a, b) => a.p - b.p).map((m) => {
    const order = m.below ? [2, 3, 0, 1] : [0, 1, 2, 3]
    const lane = order.find((l) => used[l].every((p) => Math.abs(p - m.p) >= LANE_GAP)) ?? order[0]
    used[lane].push(m.p)
    return { ...m, lane }
  })
  const level = Math.max(0, ...placed.map((m) => (m.lane % 2) + 1))
  return {
    pad: level ? level * 12 + 6 : 0,
    els: placed.map((m) => (
      <span key={`${m.lane}-${m.p}`} className={`absolute -translate-x-1/2 whitespace-nowrap text-[10px] leading-none tabular-nums ${m.cls}`} style={{ left: `${m.p}%`, [m.lane < 2 ? 'bottom' : 'top']: `calc(100% + ${6 + (m.lane % 2) * 12}px)` }}>{m.text}</span>
    )),
  }
}

const BAND_MARGIN_HINT = `${CONFIRMED_HINT}
구간: 계약 1건의 공급가(부가세 제외, 원화 환산). 하한 포함, 상한 미포함입니다.
손익분기: 구간에 나눈 고정비 ÷ 구간 매출(영업이익 0). 운영, 영업, 경영지원, 나머지 고정비를 각각의 기준으로 구간에 나눕니다.
하한: 미달이면 결재입니다. 하이라키 「구간별 최소 마진 미달 안건」, 봇 섭외 예산과 같은 식입니다.
목표: 영업이익 목표를 맞추는 마진입니다.
지금 매출 기준 손익분기: 같은 고정비 ÷ 지금 매출입니다. 참고로만 보여 주고 선은 움직이지 않습니다.
300만 미만 1인, 다인: 같은 계약을 지급받은 크리에이터 수(1명, 2명 이상)로 나눈 마진율입니다. 손익분기는 각자, 하한과 목표는 300만 미만 값 그대로이고 「건수 n%」는 손익분기 계산에 쓴 건수 비중입니다. 「크리에이터 지급 없음」 계약은 어느 쪽에도 넣지 않습니다.
수수료형 제외: 공급가가 0원이거나 없는데 크리에이터 지급 원가가 붙은 계약(매출이 수수료라 공급가 대비 마진율이 안 나옴)은 구간, 1인, 다인 모두에서 뺍니다.
표본: 원가 확정 계약이 10건 미만인 구간은 「표본 n건, 참고」로 표시합니다. 마진율은 그 구간 계약만으로 셉니다.
선 값과 계산 방식: 노션 「영업이익 목표와 계약 금액 구간별 목표 마진」. 화면 값은 주간 리포트에서 읽습니다.`

/** 구간별 마진율과 하한, 목표(인혁 261207): 개요 마진 타일과 같은 원가 확정 계약(confirmedMargin)을 공급가 구간(MARGIN_BANDS)으로 나눔.
 *  선(손익분기, 하한, 목표)은 brain 추이 파일 band_lines 에서만(공개 레포라 예비값 없음), 없으면 선 없이 마진율만 */
function BandMargin({ model, lines, isThin, gap25, period }: { model: Model; lines: FunnelTrend['band_lines']; isThin: (month: string) => boolean; gap25: boolean; period: string }) {
  // 수수료형(isFee)은 구간, 1인, 다인 계산에서 뺌
  const fees = model.contracts.filter(isFee).length
  const inBand = (b: (typeof MARGIN_BANDS)[number]) => model.contracts.filter((x) => !isFee(x) && x.supply != null && x.supply >= b.lo && (b.hi == null || x.supply < b.hi))
  const rows = MARGIN_BANDS.map((b, i) => ({ ...b, floor: lines ? lines.floor[i] / 100 : null, goal: lines ? lines.goal[i] / 100 : null, be: lines ? lines.be[i] / 100 : null, m: confirmedMargin(inBand(b), isThin) }))
  const n = rows.reduce((a, r) => a + r.m.n, 0)
  if (!n) return null
  // 300만 미만 1인, 다인(인혁 261218): 선은 300만 미만 줄 하한, 목표 그대로(별도 값 없음)에 손익분기만 따로. 지금 마진율은 같은 계약 집합을
  // 지급받은 크리에이터 수(리소스 역산 solo와 같은 creatorKey, 묶음 합산 지급)로 나눔. 0명(지급 없음 계약)은 어느 쪽에도 넣지 않음
  const heads = (x: ContractRow) => new Set(x.payouts.filter((p) => !isDead(p)).map(creatorKey)).size
  const small = (lines?.small?.rows ?? []).map((s) => ({ ...s, m: confirmedMargin(inBand(MARGIN_BANDS[0]).filter((x) => (s.label === '1인' ? heads(x) === 1 : s.label === '다인' && heads(x) > 1)), isThin) }))
  // 눈금 숫자가 막대 안에 들게 축 끝은 마진율과 세 선, 1인·다인 손익분기와 마진율 가운데 큰 값
  const top = Math.max(0.6, ...rows.flatMap((r) => [r.m.rate ?? 0, r.be ?? 0, r.floor ?? 0, r.goal ?? 0]), ...small.flatMap((s) => [s.be / 100, s.m.rate ?? 0]))
  const at = (v: number) => `${(100 * Math.max(0, v)) / top}%`
  const marks = (ms: { v: number; text: string; cls: string; below?: boolean }[]) => laneMarks(ms.map((m) => ({ ...m, p: (100 * Math.max(0, m.v)) / top })))
  // 한 줄: 채운 막대(지금 마진율) + 손익분기, 하한, 목표 눈금과 숫자 + 오른쪽 목표까지 %p. sub 는 300만 미만 아래 1인, 다인(얇은 막대)
  const bar = (label: React.ReactNode, v: number | null, be: number | null, floor: number | null, goal: number | null, tone: string, sub = false) => {
    const gap = v == null || goal == null ? null : goal - v
    const lm = marks([
      ...(be != null ? [{ v: be, text: `${Math.round(be * 100)}%`, cls: 'text-amber-300' }] : []),
      ...(floor != null ? [{ v: floor, text: `${Math.round(floor * 100)}%`, cls: 'text-red-400' }] : []),
      ...(goal != null ? [{ v: goal, text: `${Math.round(goal * 100)}%`, cls: 'text-neutral-100' }] : []),
      ...(v != null ? [{ v, text: pct(v), cls: `font-medium ${floor != null && v < floor ? 'text-red-400' : 'text-neutral-200'}`, below: true }] : []),
    ])
    const tick = `absolute -top-1 w-0.5 ${sub ? 'h-4' : 'h-5'}`
    return (
      <div className="col-span-full grid grid-cols-subgrid items-center">
        {label}
        <span className={`relative ${sub ? 'h-2' : 'h-3'} rounded-r bg-neutral-800/60 max-sm:order-last max-sm:col-span-2`} style={{ margin: `${lm.pad}px 0` }}>
          {v != null && <span className={`block h-full rounded-r ${tone}`} style={{ width: at(v) }} />}
          {be != null && <i className={`${tick} bg-amber-300`} style={{ left: at(be) }} />}
          {floor != null && <i className={`${tick} bg-red-400`} style={{ left: at(floor) }} />}
          {goal != null && <i className={`${tick} bg-neutral-100`} style={{ left: at(goal) }} />}
          {lm.els}
        </span>
        <span className="whitespace-nowrap text-right tabular-nums text-neutral-500">{!lines ? '선 상수가 아직 없습니다' : gap == null ? '' : gap > 0 ? `−${(gap * 100).toFixed(1)}%p` : '달성'}</span>
      </div>
    )
  }
  return (
    <Panel id="band-margin" title={<span className="inline-flex items-center gap-1">구간별 마진율과 목표<Info text={BAND_MARGIN_HINT} /></span>} sub={`${period} 원가 확정 계약 ${cnt(n)}건, 계약일 기준${fees ? `, 수수료형 ${cnt(fees)}건 제외` : ''}${gap25 ? '. 2025년 지급은 소급 등록 중이라 표본이 작습니다' : ''}`}>
      {/* 행마다 따로 그리드면 고정 칸 폭을 문구가 넘어 옆 칸과 겹침 → 바깥 한 그리드에 subgrid로 칸 폭을 모든 행이 공유. 숫자는 막대 위 눈금 자리에(인혁 261218) */}
      <div className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 text-xs sm:grid-cols-[8rem_1fr_auto]">
        {rows.map((r, i) => (
          <Fragment key={r.lo}>
            {bar(<span className="text-neutral-400">{r.label} {r.m.n < 10 ? <span className="block text-neutral-600">표본 {cnt(r.m.n)}건, 참고</span> : <span className="text-neutral-600">{cnt(r.m.n)}건</span>}</span>, r.m.rate, r.be, r.floor, r.goal, BAND_TONE[i])}
            {/* 첫 구간 아래 1인, 다인: 손익분기는 각자, 하한과 목표는 위 줄과 같은 값 */}
            {i === 0 && small.map((s) => (
              <Fragment key={s.label}>
                {bar(<span className="pl-3 text-neutral-500">{s.label} <span className="text-neutral-600">건수 {Math.round(s.share * 100)}%</span><span className="block text-neutral-600">{s.m.n < 10 ? `표본 ${cnt(s.m.n)}건, 참고` : `${cnt(s.m.n)}건`}</span></span>, s.m.rate, s.be / 100, r.floor, r.goal, BAND_TONE[0], true)}
              </Fragment>
            ))}
          </Fragment>
        ))}
        <p className="col-span-full mt-1 text-neutral-500 sm:pl-[8.75rem]"><i className="mr-1 inline-block h-2.5 w-0.5 bg-amber-300 align-middle" />손익분기 <i className="ml-3 mr-1 inline-block h-2.5 w-0.5 bg-red-400 align-middle" />하한 <i className="ml-3 mr-1 inline-block h-2.5 w-0.5 bg-neutral-100 align-middle" />목표, 막대 끝 숫자는 지금 마진율(하한 미달이면 빨강), 오른쪽 %p는 목표까지 모자란 몫</p>
        {lines && <p className="col-span-full text-neutral-500 sm:pl-[8.75rem]">전사 손익분기: 목표 매출 기준 <span className="tabular-nums text-neutral-200">{lines.be_all}%</span>(운영 {lines.n}명){lines.now != null && <>, 지금 매출 기준 <span className="tabular-nums text-neutral-200">{lines.now}%</span>(참고, 선은 그대로)</>}</p>}
      </div>
    </Panel>
  )
}

/** 리소스 역산 · 지금 운영 중(인혁 261202 「지금 보여지는 건 누적 쪽으로」): 운영보드 진행 중 안건(ongoingDeals)을 유니크코드로 계약 공급가 구간에 넣어
 *  구간별 진행 중 건수와 동시 목표(월 목표 × 운영 기간), 지금 쓰는 몫, 진행 중 1명당 공급가. 건당, 1명당 공헌이익은 진행 중엔 지급이 덜 붙어 최근 9개월 실적을 씀 */
function ReverseLive({ src, rates, today, people, ongoing, isThin, gen, target }: { src: Pick<FinanceData, 'contracts' | 'payouts'>; rates: Rates; today: string; people: NonNullable<FunnelTrend['people']> | null; ongoing: Deal[] | null; isThin: (month: string) => boolean; gen?: string; target?: FunnelTrend['goal'] }) {
  const cap = people?.load_cap
  const team = (people?.rows ?? []).filter(opsOn)
  if (!cap || !team.length || !ongoing) return null
  const { from, to, bands, all } = resourceBands(src.contracts, src.payouts, rates, today)
  const pool = cap * team.length
  const gaps = bandGaps(bands, TARGET_MIX, pool, 9)
  if (!gaps) return null
  // 운영 상한 → 월 최대 매출(카드 4개, 최근 월평균 막대). 261202 실수로 지웠다 되돌림(#272 아래로 옮김 → #274 삭제)
  const goal = atMix(bands, TARGET_MIX)
  const [max, one] = [reverseCap(goal, pool), reverseCap(goal, cap)]
  const MONTHS = 9
  const R = rotateOf(goal)
  if (!max || !one || !R) return null
  const rm = R.toFixed(1) // 수주 기준 비중으로 가중한 운영 기간(월), 총계 문구용. 구간 줄은 구간 값(ROTATE)
  const sum = (k: 'n' | 'heads' | 'supply' | 'cm') => bands.reduce((a, b) => a + b[k], 0)
  const n = sum('n')
  const actual = sum('supply') / MONTHS // 최근 9개월 월평균 계약 공급가(지급 연결 계약)
  // 지금 빈 자리: 운영팀마다 1인 기준(적정 캐파) − 지금 부담(운영 캐파 「지금」 칸과 같은 기준, 같은 반올림), 초과는 0
  const free = team.reduce((a, r) => a + Math.max(0, loadOk(cap) - Math.round((r.load?.heads ?? 0) + (r.ahead?.soon_heads ?? 0))), 0)
  const mixText = TARGET_MIX.map((m, i) => `${bandLabel(bands[i])} ${Math.round(m * 100)}%`).join(', ')
  // 9개월 창 안 지급 덜 붙은 달(하이라키 지도와 같은 isThin): 셈은 그대로 두고 대상 줄에 밝힘
  const thinIn = [...new Set(src.contracts.map((c) => c.contractDate?.slice(0, 7)).filter((m): m is string => !!m && m >= from && m <= to))].filter(isThin).sort()
  // 이름표 줄은 말풍선 대신 「구간별 숫자 표로 보기」 아래 불렛(말풍선이 화면보다 길어 아래가 안 읽히던 것)
  const capNotes = [
    `대상: 계약일이 ${from} ~ ${to}이고 크리에이터 지급이 1건 이상 붙은 계약입니다. 지급이 덜 붙은 최근 두 달, 비용 계약, 매출 제외 계약은 뺍니다.${thinIn.length ? ` 이 가운데 ${monthSpan(thinIn)}은 하이라키 지도에서 지급이 덜 붙은 달이라 건당, 1명당 공헌이익이 실제보다 높게 나올 수 있습니다.` : ''}`,
    '인원: 그 계약에 지급받은 크리에이터 수(같은 사람은 1명)입니다. 공헌이익: 공급가 − 연결된 크리에이터 지급.',
    `최대 월 매출(카드 작은 줄의 「최대」): 동시 상한 ${cap}석이 운영 기간 ${rm}개월마다 한 번 비니 한 달에 ${cnt(cap / R)}석 × 1석당 공급가입니다. 꽉 찬 상태가 이어지면 월 수주와 월 매출이 같습니다. 카드 큰 값인 적정 월 매출은 같은 방식으로 상한의 75%(1인 ${loadOk(cap)}석)까지 채운 값입니다.`,
    `운영 기간: 구간별로 운영보드 시작일(섭외 시작) ~ 종료일을 크리에이터 수로 가중한 평균입니다(3월 이후 계약, ${bands.map((b, i) => `${bandLabel(b)} ${ROTATE[i]}개월`).join(', ')}). 수주 기준 비중으로 가중하면 ${rm}개월입니다. 업로드 완료 날짜가 없어 보드 종료일로 잽니다.`,
    `수주 기준: 300만 원 미만 계약 비중 목표 35%에 맞춘 구간 비중(${mixText}). 구간마다 1명당 값은 실적 그대로입니다.`,
    `운영팀: 구성원 DB 기능 「운영」 재직자 ${team.length}명, 상한 합 ${pool}명입니다.`,
    '구간 목표 건수: 수주 기준 비중으로 캐파(상한의 75%)까지 채웠을 때 한 달 건수입니다. 「상한」 줄은 상한까지 채웠을 때입니다.',
  ]
  const cmMax = Math.max(...bands.map((b) => (b.heads ? b.cm / b.heads : 0)))
  // 구간 넣기: 유니크코드로 계약 공급가를 찾음. 코드가 없거나 계약에 공급가가 없는 안건은 「구간 모름」
  // 매출 제외 계약(통과금)은 실적, 이번 달 수주처럼 아예 뺌(261203)
  const supplyOf = new Map<string, number>()
  const excl = new Set<string>()
  for (const c of src.contracts) { const s = supplyKrw(c, rates); if (c.code && c.excluded) excl.add(c.code); if (c.code && !c.isExpense && s != null && !supplyOf.has(c.code)) supplyOf.set(c.code, s) }
  const live: { x: Deal; s: number }[][] = bands.map(() => [])
  for (const x of ongoing) {
    if (excl.has(x.code)) continue
    const s = supplyOf.get(x.code)
    if (s == null) continue
    live[bands.findLastIndex((b) => s >= b.lo)]?.push({ x, s })
  }
  const running = live.map((xs) => xs.filter(({ x }) => x.status === '진행 중'))
  const soon = live.map((xs, i) => xs.length - running[i].length)
  const okPool = loadOk(cap) * team.length
  // 역산 과정 넘김에 넘길 값: 구간 지금 월 매출(진행 중 공급가 ÷ 구간 운영 기간), 목표 합과 최대
  const nowSales = running.map((xs, i) => xs.reduce((a, { s }) => a + s, 0) / ROTATE[i])
  const nowSum = nowSales.reduce((a, b) => a + b, 0)
  // 한눈에 보기, 단계별 보기 값(인혁 261203 「75%로 병기」): 적정 한 벌이 목표, 상한 한 벌은 보조 줄(reverse-sets.ts)
  const sets = ladderSets(bands, nowSales, cap, team.length, bandLabel)
  publishLadder(bands, team.length, cap, loadOk(cap), from, to) // brain 목표 매출, 회사 목표, 다음 달 구간 선의 입력(ladder-file.ts)
  if (!sets) return null // gaps, max 와 같은 조건이라 여기서 빠지지 않음
  // 카드별 계산 과정(인혁 261202): 카드와 같은 변수, 같은 반올림으로 한 줄씩
  const seats = cnt(pool / R)
  const gh = goal.reduce((a, b) => a + b.heads, 0)
  const man1 = (x: number) => `${(x / 1e4).toLocaleString('ko-KR', { minimumFractionDigits: 1, maximumFractionDigits: 1 })}만원` // 곱한 값이 카드 값과 맞게 소수 한 자리
  const steps = (lines: React.ReactNode[]) => lines.map((l, i) => <p key={i}>{'①②③④'[i]} {l}</p>)
  const tiles: [string, string, string, React.ReactNode][] = [
    // 큰 값은 적정 캐파, 작은 줄은 최대(상한). 한눈에 보기와 같은 순서, 값은 sets 두 벌(261208)
    ['운영팀 적정 월 매출', sets.ok.total, `${team.length}명 적정 ${okPool}석 기준, 최대 ${sets.hi.total}(상한 ${pool}석)`, [
      // 구간별로 쪼갠 추산(인혁 261202): 구간 월 수주 목표 ÷ 운영 기간 = 월 신규 건수, × 건당 공급가 = 구간 월 매출. 합 = 상한 값(카드 작은 줄), 카드 큰 값은 ④의 적정
      ...steps([
        `운영팀 ${team.length}명 × 1인 상한 ${cap}석 = 동시 ${pool}석, 안건 운영 기간 ${rm}개월(구간별 기간을 인원으로 가중)이라 한 달에 비는 석 ${seats}석(월 빈 석)`,
        `월 빈 석을 소액 ${Math.round(TARGET_MIX[0] * 100)}% 안건 비중으로 구간에 나눔, 구간 월 신규 건수 = 구간 월 빈 석 ÷ 건당 크리에이터`,
        '구간 월 매출 = 월 신규 건수 × 건당 공급가(최근 9개월 실적), 공헌이익도 같은 방식',
        <>네 구간 합 = 상한 {eok2(max.sales)}, 적정(상한의 {Math.round(LOAD_OK * 100)}%) = <b className="font-semibold text-neutral-50">{sets.ok.total}</b></>,
      ]),
      // 합계 줄은 foot(tfoot)이라 머리글 정렬에서 빠짐. 월 매출은 억·만원이 섞여 원값(data-sort)으로 정렬
      <Table key="t" head={['구간', '건당 크리에이터', '월 빈 석', '월 신규', '건당 공급가', '월 매출', '월 공헌이익']}
        foot={(
          <tr className="font-semibold">
            <td className={tdl}>합계</td>
            <td className={td} />
            <td className={td}>{cnt(gaps.reduce((a, g) => a + g.goal.heads, 0))}명</td>
            <td className={td}>{gaps.reduce((a, g) => a + g.goal.n, 0).toFixed(1)}건</td>
            <td className={td} />
            <td className={td}>{eok2(gaps.reduce((a, g) => a + g.goal.supply, 0))}</td>
            <td className={td}>{eok(gaps.reduce((a, g) => a + g.goal.cm, 0))}</td>
          </tr>
        )}>
        {gaps.map((g, i) => (
          <tr key={bands[i].lo}>
            <td className={tdl}>{bandLabel(bands[i])}</td>
            <td className={td}>{bands[i].n ? `${(bands[i].heads / bands[i].n).toFixed(1)}명` : '-'}</td>
            <td className={td}>{cnt(g.goal.heads)}명</td>
            <td className={td}>{g.goal.n.toFixed(1)}건</td>
            <td className={td}>{bands[i].n ? won2(bands[i].supply / bands[i].n) : '-'}</td>
            <td className={td} data-sort={g.goal.supply}>{eok(g.goal.supply)}</td>
            <td className={td}>{won2(g.goal.cm)}</td>
          </tr>
        ))}
      </Table>,
      <p key="p" className="text-xs text-neutral-500">건당 공급가, 공헌이익: 최근 {MONTHS}개월 계약 {cnt(n)}건 실적, 지급이 붙은 계약만</p>,
    ]],
    ['운영 담당 1인 적정 월 매출', won2(one.sales * LOAD_OK), `최대 ${won2(one.sales)}, 1명당 공급가 ${won2(max.perHead)}`, steps([
      `1인 상한 ${cap}석 ÷ ${rm}개월 = 월 ${cnt(cap / R)}석`,
      `× 1명당 공급가 ${man1(one.perHead)} = 상한 ${won2(one.sales)}`,
      <>× 적정 {Math.round(LOAD_OK * 100)}% = <b className="font-semibold text-neutral-50">{won2(one.sales * LOAD_OK)}</b></>,
    ])],
    ['운영팀 적정 월 공헌이익', eok(max.cm * LOAD_OK), `최대 ${eok(max.cm)}, 1명당 ${won2(max.cmPerHead)}`, steps([
      `한 달에 비는 석 ${seats}석`,
      `× 1명당 공헌이익 ${won2(max.cmPerHead)} (공급가 − 크리에이터 지급, 구간 비중 가중) = 상한 ${eok(max.cm)}`,
      <>× 적정 {Math.round(LOAD_OK * 100)}% = <b className="font-semibold text-neutral-50">{eok(max.cm * LOAD_OK)}</b></>,
    ])],
    ['적정 캐파를 채우는 월 수주', `${Math.round(sets.ok.deals)}건`, `최대 ${Math.round(sets.hi.deals)}건, 지급 붙은 계약 월평균 ${Math.round(n / MONTHS)}건`, steps([
      `한 달에 비는 석 ${seats}석`,
      `÷ 건당 평균 인원 ${(gh / goal.reduce((a, b) => a + b.n, 0)).toFixed(2)}명(수주 기준 비중) = 상한 ${Math.round(max.deals)}건`,
      <>× 적정 {Math.round(LOAD_OK * 100)}% = <b className="font-semibold text-neutral-50">{Math.round(sets.ok.deals)}건</b></>,
      `지급 붙은 계약 월평균 ${Math.round(n / MONTHS)}건과 비교`,
    ])],
  ]
  // 지금 쓰는 몫: 안건 수, 크리에이터(진행 중, 인원 미상은 1명), 매출
  const headsOf = (xs: { x: Deal }[]) => xs.reduce((a, { x }) => a + dealHeads(x), 0)
  const mix: [string, number[]][] = [['안건 수', running.map((xs) => xs.length)], ['크리에이터', running.map(headsOf)], ['매출', running.map((xs) => xs.reduce((a, { s }) => a + s, 0))], ['공헌이익', running.map((xs, i) => xs.reduce((a, { s }) => a + s, 0) * (bands[i].supply ? bands[i].cm / bands[i].supply : 0))]]
  // 매출(인혁 261204): 진행 중 공급가 합. 공헌이익은 진행 중 지급이 덜 붙어 추정(인혁 261204): 진행 중 공급가 × 구간 9개월 공헌이익률. 9개월 실적 비중은 개요 탭 BandShare
  // 1명당 공급가: 인원 미상(계약 인원 빈칸이라 1명으로 센) 안건은 1명당 값을 부풀려 뺌(261202 3,000만 이상 1,346만원)
  const known = running.map((xs) => xs.filter(({ x }) => !x.unknown && x.heads > 0))
  const perHead = known.map((xs) => { const h = headsOf(xs); return { h, v: h ? xs.reduce((a, { s }) => a + s, 0) / h : 0 } })
  const liveMax = Math.max(0, ...perHead.map((x) => x.v))
  // 지금 단가로 꽉 채우면(인혁 261203 「현실적일까」): 진행 중 + 곧 시작 안건(인원 미상 뺌)의 공급가 합 ÷ Σ(인원 × 구간 운영 기간) × 캐파(상한의 75%). 적정 눈금과 같은 기준(인혁 261204).
  // 9개월 실적, 수주 기준 비중 대신 지금 받은 안건의 1명당 공급가와 구간 섞임 그대로라 최대보다 현실에 가까운 값
  const nowSet = live.flatMap((xs, i) => xs.filter(({ x }) => !x.unknown && x.heads > 0).map(({ x, s }) => ({ s, w: dealHeads(x) * ROTATE[i] })))
  const nowW = nowSet.reduce((a, x) => a + x.w, 0)
  const real = nowW ? (okPool * nowSet.reduce((a, x) => a + x.s, 0)) / nowW : null
  // ① 실적 막대 축: 0 ~ 최대(더 크면 실적)
  const axis = Math.max(max.sales, actual, real ?? 0) * 1.08 // 오른쪽 끝 라벨이 패널 밖으로 안 나가게 여백
  const at = (x: number) => `${(100 * x) / axis}%`
  const marks: [string, number][] = [...(real ? [['지금 단가', real] as [string, number]] : []), ['적정', max.sales * LOAD_OK], ['최대', max.sales]]
  const total = running.reduce((a, xs) => a + xs.length, 0)
  const tip = '지금: 운영보드 상태 「진행 중」 안건입니다(운영 캐파 표 펼침과 같은 목록). 곧 시작(진행 전, 섭외 중)은 따로 셉니다.\n'
    + '구간: 유니크코드로 찾은 계약 공급가(부가세 제외, 원화 환산)입니다. 하한 포함, 상한 미포함입니다.\n'
    + `이달 목표(맨 위 줄): brain 주간 잡이 그 달 1일 운영 인원(구성원 DB 기능 「운영」, 운영 투입일, 운영 종료일) × 1인 30석을 고정 입력(구간 비중, 운영 기간, 건당 크리에이터, 건당 공급가)으로 바꾼 값입니다. 하이라키 안건 수 목표와 같은 값이고 그 달 안에서는 바뀌지 않습니다.\n`
    + `참고 계산(아래 막대, 카드, 표): 캐파 ${okPool}석(1인 ${loadOk(cap)}석, 상한 ${pool}석의 75%)이 운영 기간 ${rm}개월마다 비니 월 빈 석 ${cnt(okPool / R)}석. 소액 ${Math.round(TARGET_MIX[0] * 100)}% 안건 비중으로 구간에 나누고, 구간 월 빈 석 ÷ 건당 크리에이터 = 월 건수, × 건당 공급가 = 월 매출입니다. 건당 값은 최근 9개월 실적이라 달마다 움직입니다.\n`
    + '공헌이익은 진행 중 안건에 지급이 덜 붙어 최근 9개월 실적으로 씁니다.\n'
    + `지금 단가: 진행 중 + 곧 시작 안건(인원 미상 뺌)의 공급가 합 ÷ (크리에이터 수 × 구간 운영 기간)의 합 × 캐파 ${okPool}석. 지금 받은 안건의 1명당 공급가로 캐파를 채웠을 때 월 매출이라 적정 눈금과 같은 기준입니다.`
  return (
    <Panel id="reverse" title={<span className="flex flex-wrap items-center gap-x-2 gap-y-1">매출 바텀업 <Info text={tip} /><AsOf t={gen} /></span>} sub={`운영 적정 캐파(상한의 75%)를 월 매출로 바꾼 값입니다. 맨 위 줄이 이달 목표, 그 아래는 참고: 최근 ${MONTHS}개월(${from} ~ ${to}) 계약 ${cnt(n)}건 실적, 운영 기간 구간별(평균 ${rm}개월) 기준. 구간별 지금은 운영보드 진행 중 ${total}건${soon.some(Boolean) ? `, 곧 시작 ${soon.reduce((a, b) => a + b, 0)}건` : ''}`}>
      {/* 이달 목표(인혁 261214): brain 이 낸 값 하나. 아래 9개월 실적 계산은 참고 */}
      {target && (
        <div className="space-y-1">
          <p className="text-sm text-neutral-300">
            {Number(target.month.slice(5))}월 목표: {Number(target.month.slice(5))}월 1일 운영 {target.n}명 × 1인 {Math.round(target.seats / target.n)}석 = 캐파 {target.seats}석 → 월 <b className="font-semibold text-neutral-50">{target.deals}건</b>, 매출 <b className="font-semibold text-neutral-50">{eok2(target.sales)}</b>, 공헌이익률 {target.cm}% 이상, 영업이익 {won2(target.op)}
          </p>
          <p className="text-xs text-neutral-500">아래는 참고(최근 {MONTHS}개월 실적 기준): 건당 크리에이터, 건당 공급가를 최근 실적으로 바꿔 넣은 값이라 목표와 다를 수 있습니다.</p>
        </div>
      )}
      {/* ① 지금 실적이 최대치의 어디쯤인가 */}
      <div className="space-y-2">
        <p className="text-sm text-neutral-300">
          지급 붙은 계약 월평균 <b className="font-semibold text-neutral-50">{eok2(actual)}</b>, 소액 35% 수주 기준 적정 캐파의 <b className="font-semibold text-neutral-50">{Math.round((100 * actual) / (max.sales * LOAD_OK))}%</b>
          {real != null && <>. 지금 받은 안건 단가로 캐파를 채우면 <b className="font-semibold text-neutral-50">{eok2(real)}</b></>}
        </p>
        {/* 눈금(인혁 261130 「눈금이 좀 보이면」): 막대 위아래로 넘는 4px 기둥 + 패널색 테두리, 아래에 이름과 금액 두 줄. 지금 실적 끝에도 같은 꼴 라벨 */}
        <div className="relative h-9">
          <div className="absolute inset-x-0 top-3 h-3 rounded-full bg-neutral-800" />
          <div className="absolute left-0 top-3 h-3 rounded-full bg-neutral-300" style={{ width: at(actual) }} title={`최근 ${MONTHS}개월 월평균 계약 공급가 ${won(actual)}(지급 붙은 계약)`} />
          {marks.map(([k, v]) => (
            <span key={k} className="absolute top-0 h-9 w-1 -translate-x-1/2 rounded-full bg-blue-300 ring-2 ring-neutral-900 light:bg-blue-700" style={{ left: at(v) }} title={`${k} ${won(v)}`} />
          ))}
        </div>
        <div className="relative h-8 text-[11px] leading-tight">
          <span className="absolute left-0 text-neutral-500">0</span>
          {([['월평균', actual, false], ...marks.map(([k, v]) => [k, v, true])] as [string, number, boolean][]).map(([k, v, tick]) => (
            // 좁은 화면은 월평균 라벨을 숨김(지금 단가 라벨과 겹침, 같은 값이 위 문장에 굵게 있음)
            <span key={k} className={`absolute -translate-x-1/2 whitespace-nowrap text-center${k === '월평균' ? ' max-sm:hidden' : ''}`} style={{ left: at(v) }}>
              <span className={`block ${tick ? 'text-blue-300 light:text-blue-700' : 'text-neutral-400'}`}>{k}</span>
              <span className="block text-xs font-semibold tabular-nums text-neutral-50">{eok2(v)}</span>
            </span>
          ))}
        </div>
      </div>

      {/* ② 수주 기준(소액 35%) 최대치 */}
      <ReverseTiles tiles={tiles} />

      {/* 한눈에 보기(인혁 261203 「이 화면이 관건」): 자리 → 구간 배분 → 월 리소스 → 월 수주 → 월 매출 목표 → 지금 → 부족분 */}
      <ReverseLadder team={team.length} nowTotal={eok(nowSum)} ok={sets.ok} hi={sets.hi} />

      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-3">
          <p className="text-sm text-neutral-300">구간별로 쓰는 몫 <span className="text-neutral-500">지금 진행 중, 공헌이익은 진행 중 공급가 × 구간별 최근 9개월 공헌이익률로 추정</span></p>
          {mix.map(([k, xs]) => {
            const t = xs.reduce((a, b) => a + b, 0)
            return (
              <div key={k} className="grid grid-cols-[5rem_1fr] items-center gap-3 text-xs">
                <span className="text-neutral-400">{k}</span>
                <span className="flex h-6 gap-0.5 overflow-hidden rounded">
                  {xs.map((v, i) => {
                    const p = t ? (100 * v) / t : 0
                    return p > 0 && (
                      <span key={bands[i].lo} className={`flex items-center justify-center ${BAND_TONE[i]} ${BAND_TEXT[i]}`} style={{ width: `${p}%` }} title={`${bandLabel(bands[i])}: ${pct(p / 100)}`}>
                        {p >= 8 && `${Math.round(p)}%`}
                      </span>
                    )
                  })}
                </span>
              </div>
            )
          })}
          <div className="flex flex-wrap gap-x-4 gap-y-1 pl-[5.75rem] text-xs text-neutral-400">
            {bands.map((b, i) => (
              <span key={b.lo} className="flex items-center gap-1.5 whitespace-nowrap"><i className={`h-2.5 w-2.5 rounded-sm ${BAND_TONE[i]}`} />{bandLabel(b)}</span>
            ))}
          </div>
        </div>

        <div className="space-y-3">
          <p className="text-sm text-neutral-300">크리에이터 1명당 공급가 <span className="text-neutral-500">진행 중, 회색은 최근 9개월 실적</span></p>
          {bands.map((b, i) => {
            const { h, v } = perHead[i]
            const skip = running[i].length - known[i].length
            return (
              <div key={b.lo} className="grid grid-cols-[7rem_1fr_9rem] items-center gap-3 text-xs">
                <span className="text-neutral-400">{bandLabel(b)}</span>
                <span className="h-3 rounded-r bg-neutral-800/60">
                  <span className={`block h-3 rounded-r ${BAND_TONE[i]}`} style={{ width: `${liveMax ? Math.max(1, (100 * v) / liveMax) : 0}%` }} />
                </span>
                <span className="text-right tabular-nums text-neutral-200" title={`진행 중 ${known[i].length}건, 크리에이터 ${h}명${skip ? `, 인원 미상 ${skip}건 제외` : ''}`}>
                  {h ? won2(v) : '-'} <span className="text-neutral-500">{b.heads ? won2(b.supply / b.heads) : '-'}</span>
                </span>
              </div>
            )
          })}
        </div>
      </div>

      {/* 역산 과정 넘김(인혁 261203): 자리 → 1건당 칸 → 월 수주 → 구간 → 월 매출 → 지금과 부족분. 패널 안 접힘(인혁 「기존 패널에 접어서」) */}
      <details className="rounded-lg border border-neutral-800 px-4 py-2.5">
        <summary className="cursor-pointer text-xs text-neutral-400">역산 과정 단계별로 보기</summary>
        <div className="mt-3">
          <ReverseSteps team={team.length} avg={pool / max.deals} nowTotal={eok(nowSum)} ok={sets.ok} hi={sets.hi} />
        </div>
      </details>
      <details className="rounded-lg border border-neutral-800 px-4 py-2.5">
        <summary className="cursor-pointer text-xs text-neutral-400">구간별 숫자 표로 보기</summary>
        <div className="mt-3 space-y-3">
          <Table head={['구간(공급가)', '안건 수', '건당 인원', '단독 비율', '건당 공급가', '1명당 공급가', '1명당 공헌이익', '공헌이익 몫']}>
            {bands.map((b) => (
              <tr key={b.lo}>
                <td className={tdl}>{bandLabel(b)}</td>
                <td className={td}>{cnt(b.n)}</td>
                <td className={td}>{b.n ? `${(b.heads / b.n).toFixed(1)}명` : '-'}</td>
                <td className={td}>{b.n ? pct(b.solo / b.n) : '-'}</td>
                <td className={td}>{b.n ? won2(b.supply / b.n) : '-'}</td>
                <td className={td}>{b.heads ? won2(b.supply / b.heads) : '-'}</td>
                <td className={td}>{b.heads ? won2(b.cm / b.heads) : '-'}</td>
                <td className={td}>{sum('cm') ? pct(b.cm / sum('cm')) : '-'}</td>
              </tr>
            ))}
          </Table>
          <Notes items={capNotes} />
        </div>
      </details>
      <Notes items={[
        `지금 빈 석 ${cnt(free)}석을 한 번에 채우는 계약 총액은 ${eok(free * max.perHead)}입니다. 한 번만 생기는 여유라 월 매출이 아닙니다.`,
        `「지급 붙은 계약 월평균」은 최근 ${MONTHS}개월 계약 가운데 크리에이터 지급이 붙은 계약만 셉니다. 같은 기간 매출 계약의 건수 ${pct(all.n ? n / all.n : null)}, 공급가 ${pct(all.supply ? sum('supply') / all.supply : null)}입니다.`,
        '하이라키, 팀별 관리지표의 목표는 맨 위 「이달 목표」 줄(그 달 1일 운영 인원 × 고정 입력, 그 달 안에서 고정)이고, 그 아래 이 패널 계산은 최근 9개월 실적으로 매번 다시 세는 참고값입니다.',
      ]} />
    </Panel>
  )
}

// 리소스 패널과 분기 한 장 제목 옆 계산 시각(261129). 매일 아침 갱신이라 26시간 넘으면 잡이 빠진 것으로 보고 노랑. 옛 파일에 generated_at 이 없으면 생략
const RES_REFRESH = '매일 아침(화~일 06:50, 월 07:00) 다시 계산합니다.'
function AsOf({ t }: { t?: string }) {
  if (!t || Number.isNaN(Date.parse(t))) return null
  const late = Date.now() - Date.parse(t) > 26 * 3_600_000
  return <span className={`text-xs font-normal ${late ? 'text-amber-400' : 'text-neutral-500'}`}>기준 {stamp(t)}{late && ': 26시간 넘게 갱신이 없음, 아침 계산 잡 확인 필요'}</span>
}

// 맡은 안건이 0건이어도 두 패널에 보일 사람(261129 나 7): 구성원 DB 기능(roles) 「운영」이고 재직(status). 퇴사자, 운영 아닌 0건 행은 숨김
// 합류 대기(wait, opsRoster)는 운영팀 줄에 흐리게만 보이고 운영팀 합계, 빈 석, 바텀업 인원에서 빠짐
const mdOf = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}` // YYYY-MM-DD -> M/D
const opsOn = (r: NonNullable<FunnelTrend['people']>['rows'][number]) => r.roles.includes('운영') && r.status === '재직' && !r.wait

// 운영팀 명단(인혁 261214): 구성원 DB 「운영 투입일」, 「운영 종료일」(brain ops_from, ops_to). brain ops_roster 와 같은 규칙으로
// 투입일이 오늘 뒤면 wait(흐린 줄, 투입일 전 주별 칸은 joined 로 회색 빈칸), 종료일이 오늘 이하인 재직자는 운영에서 빼 그 밖 담당(out, 0건이어도 보임).
// 날짜가 지나면 배포 없이 풀림. 안건 없는 사람의 0 행은 brain 이 만듦
function opsRoster(people: NonNullable<FunnelTrend['people']> | null, today: string): typeof people {
  if (!people) return people
  return {
    ...people,
    rows: people.rows.map((r) => {
      if (r.ops_to && r.ops_to <= today) return { ...r, roles: r.roles.filter((x) => x !== '운영'), out: true }
      const from = r.ops_from
      if (!from || !r.roles.includes('운영') || today >= from) return r
      return { ...r, joined: r.joined && r.joined > from ? r.joined : from, wait: `${Number(from.slice(5, 7))}월 합류` }
    }),
  }
}
// 게이지 셋째 토막(날짜 없음, 정리 필요): 같은 색 사선 무늬
const STRIPES = 'repeating-linear-gradient(135deg, #000 0 3px, transparent 3px 5px)'
// 밝은 테마 막대 색(261130): DOT(500단계)는 회색 막대 바탕(#d2d2d2)과 흰 칸에서 대비 3 미만이라 같은 색의 짙은 단계로. [운영 중·사선, 곧 시작].
// 곧 시작은 opacity-50 대신 한 단계 옅은 색(반투명은 바탕과 섞여 3을 못 넘김). red, amber 900 이상은 밝은 테마 블록이 옅은 색으로 뒤집어 800까지만
const LIGHT_SEG = { green: ['light:bg-emerald-900', 'light:bg-emerald-700'], yellow: ['light:bg-amber-800', 'light:bg-amber-700'], red: ['light:bg-red-800', 'light:bg-red-600'] } as const

/** 운영 리소스(인혁 261127~261129, 261129 게이지와 리소스 예측 두 패널을 한 표로): 사람마다 지금 부담(진행 중 + 곧 시작 안건의 크리에이터 수 합 ÷ 상한)과 주별 여유.
 *  값은 주간 잡 사람 단면 load.heads + ahead.soon_heads, 칸은 상한 − 그 주에도 진행 중일 크리에이터 수(people.ahead). 줄을 누르면 구성과 맡은 안건, 표 아래 「손볼 것」 */
function Load({ people, gen, today, goneOn = () => null, goal }: { people: NonNullable<FunnelTrend['people']> | null; gen?: string; today?: string; goneOn?: (n: string) => string | null; goal?: FunnelTrend['goal'] }) {
  // 1인 기준 = 적정 캐파(상한의 75%, 인혁 261216 「40석 말고 30석 기준」): 비율, 막대, 빈 석, 색 모두 이 값. 상한은 설명 문구에만
  const hi = people?.load_cap
  const cap = hi ? loadOk(hi) : undefined
  // 부담 = 진행 중 + 곧 시작 안건의 크리에이터 수(인혁 261128, 업로드 완료 전까지. 인원 미상 안건은 1명). 안건 수는 보조
  const busy = (r: NonNullable<typeof people>['rows'][number]) => (r.load?.heads ?? 0) + (r.ahead?.soon_heads ?? 0)
  const all = (people?.rows ?? []).filter((r) => !!r.load && ((r.load.deals ?? 0) + (r.ahead?.soon ?? 0) > 0 || opsOn(r) || !!r.wait || (!!r.out && r.status === '재직'))).sort((a, b) => busy(b) - busy(a))
  if (!cap || !all.length) return null
  // 토막 막대(나 1)는 brain 이 soon_nodate 를 내려 줄 때만. 옛 파일은 지금처럼 한 색 막대
  const segOn = all.some((r) => typeof r.ahead?.soon_nodate === 'number')
  // 지난 7일 자동으로 정산 단계로 넘어간 안건(나 6), 종료일 순
  const left = Array.isArray(people?.left) ? [...people!.left].sort((x, y) => x.end.localeCompare(y.end)) : []
  // 주별 칸: 지난 주 기록(people.hist, 마지막은 이번 실행이라 뺌) + 지금 + ahead_at 주마다. ahead_at 없는 옛 파일은 칸 없이 지금 부담만
  const at = people?.ahead_at ?? []
  const md = (d: string) => `${Number(d.slice(5, 7))}/${Number(d.slice(8, 10))}`
  const hist = at.length ? (people?.hist ?? []).slice(0, -1) : []
  // 지난 주 칸(261202): brain people.past(운영보드 날짜로 다시 계산한 12주). 같은 주(월~일) 계산 기록(hist)이 있으면 그 기록으로 통째로, past 없는 옛 파일은 기록만
  const mon = (d: string) => { const t = Date.parse(d); return t - ((new Date(t).getUTCDay() + 6) % 7) * 86_400_000 }
  const past = at.length && people?.past ? people.past.map((p) => hist.find((h) => mon(h.d) === mon(p.d)) ?? p) : hist
  // 부담을 한 번만 반올림하고 여유 = 기준 − 그 값(261129: 게이지 숫자와 .5에서 1명 어긋나던 것)
  const free = (x: number) => cap - Math.round(x)
  // 칸 날짜(연도 포함): 지금 칸은 계산한 날(KST), 옛 파일이라 generated_at 이 없으면 기준일
  const nowDay = gen && !Number.isNaN(Date.parse(gen)) ? stamp(gen).slice(0, 10) : (today ?? at[0])
  // 계약 종료일로 대신한 운영 기간은 시작일 + 60일까지만 셈(brain OPS_MAX_DAYS, 보드 종료일은 자르지 않음). 기준일 + 60일 뒤 칸은 캠페인 종료일이 적힌 안건, 정리 필요, 곧 시작만 남는 구간.
  // 기준일 = 리소스 칸 기준일(ahead_at[0] − 7일, brain AHEAD 첫 칸 7일). brain 묶음 2부터 실행일이라 리포트 기준일(today)과 다름, 옛 파일은 둘이 같음
  const t0 = at.length ? Date.parse(at[0]) : NaN
  // brain 기준일(ahead_at[0] − 7일): 시작일이 이 날 이하인 곧 시작 안건은 이미 시작(month-seats begun)
  const ref = Number.isNaN(t0) ? (today ?? '') : new Date(t0 - 7 * 86_400_000).toISOString().slice(0, 10)
  const lim = Number.isNaN(t0) ? null : new Date(t0 + 53 * 86_400_000).toISOString().slice(0, 10)
  const late = past.length + 1 + (lim ? at.filter((d) => d <= lim).length : at.length)
  const est = people?.ahead_est_days ?? 30
  const estTag = `(시작일 + ${est}일 추정)`
  // 미배정, 인계 미지정은 사람이 아니라 상한 대비 막대와 여유(상한 − 인원)가 뜻이 없어 인원만(주별 칸 없음, 그 밖 담당 맨 끝)
  const solo = (r: (typeof all)[number]) => r.name === '미배정' || r.name === '인계 미지정'
  // 손볼 것 목록의 안건 링크: 항목 page_id, 없으면 같은 유니크코드의 deal_list 항목 page_id
  const pid = new Map(all.flatMap((r) => (r.load?.deal_list ?? []).filter((x) => x.code && x.page_id).map((x) => [x.code, x.page_id] as const)))
  const deal = (x: { code: string; name: string; page_id?: string }) => {
    const id = x.page_id || (x.code ? pid.get(x.code) : undefined)
    return id ? <a href={notion(id)} target="_blank" rel="noopener noreferrer" className={LINK}>{x.name}</a> : x.name
  }
  const tag = (t: string) => <span key={t} className="ml-1 text-[11px] text-neutral-500">{t}</span>
  // 펼침 안건 표(261129): 「확인」 칸 꼬리표. 손볼 일은 노랑(funnel-trend Ops 색), 참고는 회색(page.tsx 「시트」 표시와 같은 칩)
  const chip = (t: string, warn: boolean) => <span key={t} className={`whitespace-nowrap rounded px-1 text-[10px] ${warn ? 'bg-amber-950/30 text-amber-300 light:text-amber-200' : 'bg-neutral-800 text-neutral-400'}`}>{t}</span>
  const ymd = (d: string) => (d ? d.slice(2).replace(/-/g, '.') : '-')
  const checkTip = '정리 필요: 종료일이 지났거나 시작일과 종료일이 모두 없는 진행 중 안건입니다. 운영보드 상태가 바뀔 때까지 모든 칸을 차지합니다.\n'
    + '시작일 없음: 시작일이 없는 곧 시작 안건입니다. 모든 칸에 들어갑니다.\n'
    + `기간 꼬리표: 「60일 기준」은 계약 종료일이 운영과 무관하게 길게 잡히기도 해서 시작일 + 60일까지만 센 안건입니다. 「추정」은 운영보드 종료일과 계약 종료일이 둘 다 없어 시작일 + ${est}일로 추정한 안건입니다.`
  // 인원 출처(brain deal_list.src: 계약, 확보, 지급, 모르면 ""). 키가 하나라도 있는 파일에서만 크리에이터 ⓘ와 「계약 인원 필요」 크리에이터 칸(옛 파일은 지금 화면 그대로)
  const srcOn = (people?.rows ?? []).some((r) => (r.load?.deal_list ?? []).some((x) => 'src' in x))
  const srcTip = '인원은 운영보드 계약 인원, 확보 인원 중 큰 값이고, 둘 다 비어 있으면 지급 받는 사람 수입니다.\n'
    + '지급 기준: 계약 인원이 비어 지급 행 수로 센 안건입니다. 대행사 묶음 지급은 1명으로 잡히니 운영보드 「계약 인원」을 채워 주세요.\n'
    + '미상: 셋 다 없어 1명으로 셈.'
  // 지금 운영 명단 밖으로 나간 날(인혁 261214): 퇴사일, 없으면 운영 종료일이 지난 퇴사 처리자(리카처럼 퇴사일 전 휴가). 운영 종료 재직자는 그 밖 담당 그대로
  const endOf = (r: (typeof all)[number]) => goneOn(r.name) ?? (r.out && r.status !== '재직' ? r.ops_to ?? null : null)
  const row =(r: (typeof all)[number]): HeatRow => {
    const out = endOf(r) // 그 날 뒤 칸은 빈칸
    const pre = (d: string) => (!!r.joined && d < r.joined) || (!!out && d > out)
    const l = r.load!
    const a = r.ahead
    // 한 번만 반올림(261129): 「지금」 여유 = 기준 − 이 값, 색과 %도 이 값으로. 기준 초과는 석 수와 % 글자도 빨강
    const b = Math.round(busy(r))
    const unk = l.unknown + (a?.soon_unknown ?? 0)
    const p = (100 * b) / cap
    const so = solo(r)
    // 토막: 운영 중 | 곧 시작 | 날짜 없음·정리 필요. 전체 폭은 그대로, 토막 폭은 원값 비율(음수는 0)
    // 시작일이 지난 곧 시작(운영보드 섭외 중 등) 몫은 운영 중 토막으로(인혁 261219)
    const st = (l.deal_list ?? []).reduce((s, x) => s + (begun(x, ref) ? x.heads * x.share : 0), 0)
    const seg = a && typeof a.soon_nodate === 'number' ? [l.heads - a.stale + st, a.soon_heads - a.soon_nodate - st, a.stale + a.soon_nodate].map((x) => Math.max(0, x)) : null
    const bar = out ? <span className="text-xs text-neutral-400">{goneOn(r.name) ? '퇴사' : '운영 종료'} {mdOf(out)}</span> : r.wait ? <span className="text-xs text-neutral-400">{r.wait}(그 전엔 합계 제외)</span> : (
      <>
        <span className={`w-9 shrink-0 text-right tabular-nums ${!so && b > cap ? 'font-bold text-red-400' : 'font-medium text-neutral-100'}`}>{b}석</span>
        {so ? <span className="flex-1" /> : (
          <span className="relative h-3 min-w-0 flex-1 rounded-full bg-neutral-800">
            {seg ? (
              <i className="absolute inset-y-0 left-0 flex overflow-hidden rounded-full" style={{ width: `${Math.min(p, 100)}%` }}>
                {seg.map((x, k) => <i key={k} className={`${DOT[loadTone(b, cap)]} ${LIGHT_SEG[loadTone(b, cap)][k === 1 ? 1 : 0]} ${k === 1 ? 'opacity-50 light:opacity-100' : ''}`} style={{ flex: `${x} 1 0%`, ...(k === 2 ? { maskImage: STRIPES, WebkitMaskImage: STRIPES } : {}) }} />)}
              </i>
            ) : <i className={`absolute inset-y-0 left-0 rounded-full ${DOT[loadTone(b, cap)]} ${LIGHT_SEG[loadTone(b, cap)][0]}`} style={{ width: `${Math.min(p, 100)}%` }} />}
          </span>
        )}
        <span className={`w-10 shrink-0 text-right tabular-nums ${!so && b > cap ? 'font-semibold text-red-400' : 'text-neutral-400'}`}>{so ? '' : `${Math.round(p)}%`}</span>
      </>
    )
    // 펼침 맨 위 구성 줄(인혁 확인 261129): 막대 토막과 같은 숫자. 운영 중 = load.heads − stale, 곧 시작 = soon_heads − soon_nodate, 날짜 없음 = soon_nodate, 정리 필요 = stale(넷의 합 = 부담 원값).
    // 토막 필드가 없는 옛 파일은 운영 중, 곧 시작(soon_heads 전부), 정리 필요 셋. 각각 반올림, 보이는 값이 0이면 생략. 건수는 뒤 문장의 안건 수와 인원 미상만
    const nd = seg ? a!.soon_nodate! : 0
    const comp: [string, number][] = a
      ? [[Math.round(st) ? `운영 중(섭외 단계 ${Math.round(st)}석 포함)` : '운영 중', l.heads - a.stale + st], ['곧 시작', a.soon_heads - nd - st], ...(seg ? [['날짜 없음', nd] as [string, number]] : []), ['정리 필요', a.stale]]
      : [['운영 중', l.heads]]
    const parts = comp.map(([t, v]) => [t, Math.round(Math.max(0, v))] as const).filter(([, v]) => v).map(([t, v]) => `${t} ${v}석`)
    const deal_n = `안건 ${cnt(l.deals + (a?.soon ?? 0))}건${unk ? `(인원 미상 ${cnt(unk)}건)` : ''}`
    // 안건 표: brain load.deal_list(진행 중 + 곧 시작 안건)가 있을 때만. 미상은 heads 0 파일도 견디게 1명으로. 꼬리표는 같은 안건이 그 사람 정리 필요, 시작일 필요 목록에 있으면
    // 같은 안건: 둘 다 page_id 가 있으면 page_id(유니크코드 빈 안건도 잡힘), 아니면 유니크코드(옛 파일). 빈 키끼리는 맞추지 않음
    const same = (x: { code: string; page_id?: string }, y: { code: string; page_id?: string }) => (x.page_id && y.page_id ? x.page_id === y.page_id : !!x.code && x.code === y.code)
    // capped: brain 이 안건 줄에도 내려 주면(종료일을 시작일 + 60일로 자름) 「60일 기준」, 없으면 정리 필요 목록 것만
    const deals = Array.isArray(l.deal_list) && l.deal_list.length ? [...l.deal_list].sort((x, y) => (y.heads || 1) * y.share - (x.heads || 1) * x.share) : null
    // 표는 펼침 폭 전체(w-full, 줄 선도 끝까지), 칸은 한 줄. 좁으면 유니크코드만 말줄임(grid minmax(0, max-content) 칸이라 최소 폭 0)
    // 크리에이터는 머리글 하나 아래 두 칸: 인원(오른쪽 정렬, 가장 긴 인원 폭, 「명」 끝이 줄마다 같음) | 꼬리표(미상, 몫 1/n, 왼쪽 정렬). 정렬 번호는 td 순서라 기간, 확인은 +1
    const body = (
      <div className="space-y-2">
        <p className="text-xs text-neutral-400">{parts.length ? `${parts.join(', ')}. ${deal_n}` : deal_n}</p>
        {deals && (
          <AutoSort>
            <table className="w-full text-[13px] 2xl:text-sm">
              <thead className="text-[12px] text-neutral-500">
                <tr>
                  {['유니크코드', '상태', '크리에이터', '기간', '확인'].map((h, i) => (
                    <th key={h} colSpan={i === 2 ? 2 : undefined} className="whitespace-nowrap px-1.5 py-1.5 text-left font-medium 2xl:px-2">
                      <span className="inline-flex items-center gap-1"><SortHead i={i > 2 ? i + 1 : i}>{h}</SortHead>{i === 2 && srcOn && (
                        // 가운데 정렬: 900px에서 안건 표가 좁으면 오른쪽 정렬 말풍선이 펼침 왼쪽 밖으로, 넓으면 왼쪽 정렬이 오른쪽 밖으로 나감
                        <>
                          <span className="contents in-[.tip-up]:hidden"><Info text={srcTip} align="center" /></span>
                          <span className="hidden in-[.tip-up]:contents"><Info text={srcTip} align="center" up /></span>
                        </>
                      )}{i === 4 && (
                        // 말풍선 방향: 아래쪽 절반 줄의 펼침은 위로(ahead-heatmap 이 tip-up 을 붙임). 보이지 않는 말풍선도 표 상자 스크롤 범위를 늘려서
                        <>
                          <span className="contents in-[.tip-up]:hidden"><Info text={checkTip} align="right" /></span>
                          <span className="hidden in-[.tip-up]:contents"><Info text={checkTip} align="right" up /></span>
                        </>
                      )}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-neutral-800 text-neutral-200">
                <SortBody>
                  {deals.map((x, i) => {
                    const st = a?.stale_list.find((y) => same(x, y))
                    const nod = !!a?.nodate_list?.some((y) => same(x, y))
                    const label = x.code || x.name
                    return (
                      <tr key={i}>
                        <td className={tdl} title={x.name}>
                          <span className="flex items-center gap-1 whitespace-nowrap">
                            <span className="grid grid-cols-[minmax(0,max-content)]">
                              {/* 말줄임은 링크 자신에(감싼 span 에 걸면 키보드 포커스 테두리가 잘림) */}
                              {x.page_id ? <a href={notion(x.page_id)} target="_blank" rel="noopener noreferrer" className={`truncate ${LINK}`} title={label}>{label}</a> : <span className="truncate">{label}</span>}
                            </span>
                            {!x.code && chip('코드 없음', true)}
                          </span>
                        </td>
                        <td className={`${tdl} whitespace-nowrap`}>{x.status}</td>
                        <td className="w-px whitespace-nowrap py-2 pl-1.5 text-right tabular-nums 2xl:pl-2" data-sort={x.heads || 1}>{x.heads || 1}명</td>
                        <td className="whitespace-nowrap py-2 pr-1.5 2xl:pr-2">{x.unknown || !x.heads ? tag('미상') : x.src === '지급' ? <span className="ml-1">{chip('지급 기준', true)}</span> : x.src === '확보' && <span className="ml-1">{chip('확보', false)}</span>}{x.share !== 1 && tag(`1/${Math.round(1 / x.share)}`)}</td>
                        <td className={`${tdl} whitespace-nowrap tabular-nums`}>{x.start || x.end ? `${ymd(x.start)} ~ ${ymd(x.end)}` : '-'}</td>
                        <td className={tdl}>
                          <span className="flex gap-1">
                            {st && chip('정리 필요', true)}
                            {nod && chip('시작일 없음', true)}
                            {(x.capped || st?.capped) && chip('60일 기준', false)}
                            {x.est && chip('추정', false)}
                          </span>
                        </td>
                      </tr>
                    )
                  })}
                </SortBody>
              </tbody>
            </table>
          </AutoSort>
        )}
      </div>
    )
    return {
      name: r.name,
      b: so ? null : b,
      // 입사 전 주(칸 날짜 < 입사일)는 null(합계에서 빠짐), 칸은 joined 로 회색 빈칸(인혁 261203)
      free: a && at.length && !so ? [...past.map((h) => (h.v[r.name] == null || pre(h.d) ? null : free(h.v[r.name]))), ...[l.heads + a.soon_heads, ...a.at].map((x, i) => (pre(i ? at[i - 1] : nowDay) ? null : free(x)))] : null,
      joined: r.joined ?? null,
      left: out,
      // 운영팀이던 퇴사자: 기능 「운영」, 또는 운영 종료일로 opsRoster 가 「운영」을 뺀 사람(out)
      team: !!out && (r.roles.includes('운영') || !!r.out),
      wait: r.wait,
      est: a ? [...past.map(() => 0), 0, ...a.est_freed] : [],
      bar,
      // 손볼 것 열 꼬리표: 보이는 값이 0이면 생략(공동 담당 1/3 몫이 「0명」으로 보이던 것)
      tags: [Math.round(a?.stale ?? 0) ? `정리 ${Math.round(a!.stale)}석` : '', Math.round(nd) ? `날짜 없음 ${Math.round(nd)}석` : '', unk ? `미상 ${cnt(unk)}건` : ''].filter(Boolean),
      // deal_list 가 없는 옛 파일은 펼칠 안건이 없어 줄을 눌리지 않게(null). 빈 배열(0건 운영 인원)은 펼침 그대로
      body: Array.isArray(l.deal_list) ? body : null,
    }
  }
  // 운영팀(구성원 DB 기능 「운영」)을 위에, 트립브릿지 라인(기능 「트립브릿지」, 인혁 261129)을 가운데, 그 밖 담당과 미배정, 인계 미지정은 아래 묶음으로
  const ops = all.filter((r) => r.roles.includes('운영') && !endOf(r)).map(row)
  // 퇴사자(운영팀 포함, 인혁 261214)는 맨 아래 「퇴사자」 묶음: 회색 줄에 퇴사일(운영 종료일), 그 전 주만 칸. 운영팀이던 사람의 그 전 주 칸은 운영팀 합계에 넣음(team). 안건이 없어도 첫 칸 날짜 뒤에 나간 사람은 보임(최근 순)
  const tb = all.filter((r) => !r.roles.includes('운영') && r.roles.includes('트립브릿지') && !endOf(r)).map(row)
  const etc = all.filter((r) => !r.roles.includes('운영') && !r.roles.includes('트립브릿지') && !endOf(r))
  const d0 = past[0]?.d ?? nowDay
  const gone = (people?.rows ?? []).filter((r) => !!r.load && !!endOf(r) && (all.includes(r) || endOf(r)! >= d0)).sort((a, b) => endOf(b)!.localeCompare(endOf(a)!)).map(row)
  const rest = [...etc.filter((r) => !solo(r)), ...etc.filter(solo)].map(row)
  // 손볼 것: 정리 필요, 시작일 필요(나 1, brain 묶음 2 전 파일엔 없음), 빠진 안건(나 6), 계약 인원 필요(deal_list 의 unknown 과 src 「지급」, 유니크코드로 한 줄. 코드가 없으면 page_id, 안건명)
  const stale = all.flatMap((r) => (r.ahead?.stale_list ?? []).map((x) => ({ ...x, who: r.name })))
  const nodate = all.flatMap((r) => (r.ahead?.nodate_list ?? []).map((x) => ({ ...x, who: r.name })))
  const unknown = new Map<string, LoadDeal & { who: string[] }>()
  for (const r of all) {
    for (const x of r.load?.deal_list ?? []) {
      if (!x.unknown && x.src !== '지급') continue
      const k = x.code || x.page_id || x.name
      const u = unknown.get(k)
      if (!u) unknown.set(k, { ...x, who: [r.name] })
      else if (!u.who.includes(r.name)) u.who.push(r.name)
    }
  }
  const unk = [...unknown.values()]
  // 두 접힘 표(정리 필요, 시작일 필요)가 같이 보일 때 담당, 안건 열 폭을 같게(세로 정렬). 시작일 필요가 없으면(옛 파일) 정리 필요 표는 지금 그대로
  const COLS = ['8rem', '22rem']
  const fixes = [
    { id: 'fix-stale', label: `정리 필요 ${stale.length}줄`, n: stale.length },
    { id: 'fix-nodate', label: `시작일 필요 ${nodate.length}줄`, n: nodate.length },
    { id: 'fix-left', label: `자동으로 빠진 안건 ${left.length}건`, n: left.length },
    { id: 'fix-unknown', label: `계약 인원 필요 ${unk.length}건`, n: unk.length },
  ].filter((x) => x.n > 0)
  // 월별 석(인혁 261219): 운영팀 사용 석을 적정 석(goal.seats)과 견주고, 운영팀 밖 담당은 따로. 적정 석이나 주별 칸이 없는 옛 파일은 숨김
  const ms = goal?.seats ? monthSeats(people?.rows ?? [], nowDay, at, ref, opsOn) : null
  const seatsPanel = ms && goal && (() => {
    const mo = (m: string) => `${m.slice(2, 4) !== nowDay.slice(2, 4) ? `${m.slice(2, 4)}년 ` : ''}${Number(m.slice(5, 7))}월`
    const used = (m: (typeof ms)[number]) => Math.round(m.ops.run + m.ops.soon)
    const spare = (m: (typeof ms)[number]) => goal.seats - used(m)
    const [m0, m1] = ms
    const say = (m: (typeof ms)[number]) => (spare(m) >= 0 ? `${spare(m)}석 남음` : `${-spare(m)}석 넘음`)
    const per = Math.round(goal.seats / goal.n)
    const s = (x: number) => `${Math.round(x)}석`
    return (
      <Panel title={(
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          월별 석
          <Info text={`석: 운영하는 크리에이터 1명입니다(건, 계약 수 아님). 숫자는 모두 석(명)입니다.\n칸: 아래 운영 캐파 표의 지금 칸과 주별 칸을 달로 묶어 평균했습니다. 「칸」 열이 그 달에 든 칸 날짜입니다.\n${m1 ? `${mo(m1.month)}부터: 지금 운영보드에 잡힌 안건만 셉니다. 새 수주는 들어 있지 않아 예측이 아닙니다.\n` : ''}흐린 줄: 기준일 + 60일 뒤 칸만 있는 달로, 캠페인 종료일이 적힌 안건, 정리 필요, 곧 시작만 남습니다.\n갱신: ${RES_REFRESH}`} />
          <AsOf t={gen} />
        </span>
      )} sub={`${mo(m0.month)} 운영팀 사용 석 ${used(m0)}석(명), 적정 ${goal.seats}석에 ${say(m0)}`}>
        <Table head={['달', '칸', '운영 중', '곧 시작', '합계', '남은 석', '사용 석', '전체']} left={2}
          groups={[['', 2], ['운영팀 석(명)', 4], ['운영팀 밖 석(명)', 1], ['석(명)', 1]]}>
          {ms.map((m) => (
            <tr key={m.month} className={lim && m.days[0] > lim ? 'opacity-50' : ''}>
              <td className={`${tdl} whitespace-nowrap text-neutral-200`} data-sort={m.month}>{mo(m.month)}</td>
              <td className={`${tdl} whitespace-nowrap tabular-nums text-neutral-500`} data-sort={m.days[0]}>{m.days.map((d) => (d === nowDay ? '지금' : md(d))).join(', ')}</td>
              <td className={td}>{m.ops.stage >= 0.5 && <span className="mr-1.5 text-[11px] text-neutral-500">섭외 단계 {s(m.ops.stage)}</span>}{s(m.ops.run)}</td>
              <td className={td}>{s(m.ops.soon)}</td>
              <td className={`${td} font-medium text-neutral-50`}>{s(used(m))}</td>
              <td className={`${td} ${spare(m) < 0 ? 'font-semibold text-red-400' : ''}`} data-sort={spare(m)}>{spare(m) < 0 ? `${-spare(m)}석 넘음` : s(spare(m))}</td>
              <td className={td}>{s(m.rest)}</td>
              <td className={td}>{s(m.ops.run + m.ops.soon + m.rest)}</td>
            </tr>
          ))}
        </Table>
        {/* 열 설명은 표 아래 불렛(줄이 적은 표라 머리글 ⓘ 말풍선이 표 상자에 잘림) */}
        <Notes items={[
          '달 값: 그 달에 든 칸(지금 칸, 주별 칸)의 평균입니다. 사람별로 반올림하지 않고 합한 뒤 한 번 반올림해, 아래 표의 사람별 숫자를 더한 값과 한두 석 다를 수 있습니다.',
          '운영 중: 시작일이 지난 안건의 크리에이터 수입니다. 운영보드 상태가 섭외 중, 진행 전이어도 시작일이 지났으면 여기 넣고 그 몫을 「섭외 단계」로 따로 적습니다. 종료일이 지난 정리 필요 안건도 들어갑니다.',
          '곧 시작: 시작일이 아직 오지 않았거나 시작일이 없는 섭외 중, 진행 전 안건입니다. 시작일부터 세고 시작일이 없으면 모든 칸에 넣습니다.',
          '운영팀: 구성원 DB 기능 「운영」 재직자(투입 전 제외) 몫이고, 여러 명이 맡은 안건은 n분의 1입니다. 칸마다 따로 반올림해 운영 중 + 곧 시작과 1석 다를 수 있습니다.',
          `남은 석: 적정 ${goal.seats}석(${Number(goal.month.slice(5))}월 1일 운영 ${goal.n}명 × 1인 ${per}석) − 운영팀 합계입니다. 모든 달에 같은 적정 석을 씁니다.`,
          '아래 표 「운영팀 빈 석」과 다른 까닭: 그 값은 사람마다 빈 석을 더하고 넘친 사람은 0으로 둡니다. 남은 석은 팀 전체에서 빼서 넘친 몫이 다른 사람의 빈 석과 상쇄됩니다.',
          '운영팀 밖: 트립브릿지 라인, 그 밖 담당, 퇴사자, 미배정 몫입니다. 적정 석과 견주지 않습니다.',
        ]} />
      </Panel>
    )
  })()
  return (
    <>
      {seatsPanel}
      <Panel title={(
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          운영 캐파
          <Info text={`비율: 로드 ÷ 1인 기준 ${cap}석(적정 캐파, 상한 ${hi}석의 75%)입니다. ${cap}석을 넘으면 빨강, 꼭 ${cap}석이면 노랑이고 주별 칸 색도 같은 기준입니다.\n순서: 묶음 안에서 지금 로드가 큰 순입니다. 「지금 로드」 머리글 버튼을 누르면 빈 석이 많은 순(같으면 지금 로드가 적은 사람이 먼저)으로 바뀝니다.\n갱신: ${RES_REFRESH}`} />
          <AsOf t={gen} />
        </span>
      )} sub={`담당자마다 지금 로드(1인 기준 ${cap}석 대비)와 주별 빈 석${all.some((r) => Array.isArray(r.load?.deal_list)) ? '. 줄을 누르면 맡은 안건이 보입니다' : ''}`}>
        {segOn && (
          <p className="-mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-neutral-500">
            {['운영 중', '곧 시작', '날짜 없음, 정리 필요'].map((t, k) => (
              <span key={t} className="inline-flex items-center gap-1"><i aria-hidden className={`h-2 w-4 rounded-full bg-neutral-400 ${k === 1 ? 'opacity-50 light:bg-neutral-600 light:opacity-100' : ''}`} style={k === 2 ? { maskImage: STRIPES, WebkitMaskImage: STRIPES } : undefined} />{t}</span>
            ))}
          </p>
        )}
        <AheadHeatmap cap={cap} cols={at.length ? [...past.map((h) => md(h.d)), '지금', ...at.map(md)] : []} ds={at.length ? [...past.map((h) => h.d), nowDay, ...at] : []} past={past.length} late={late} ops={ops} tb={tb} rest={rest} gone={gone}
          fixes={fixes.map(({ id, label }) => ({ id, label }))}
          tips={{
            // 머리글별 ⓘ(인혁 261129: 제목 ⓘ 하나에 몰면 너무 길어 나눔). 문장은 예전 두 패널 ⓘ에서 옮기고 겹치는 문장만 뺌
            // 인원 식: brain 이 src 를 내려 주는 파일(새 식)만 확보 인원, 옛 파일은 옛 식 그대로
            busy: `지금 로드: 진행 중 + 곧 시작 안건의 크리에이터 수 합입니다.\n크리에이터 수는 안건마다 ${srcOn ? '운영보드 계약 인원, 확보 인원 중 큰 값(둘 다 비면 지급내역 받는 사람 수)이고' : '계약 인원, 지급내역 받는 사람 수, 봇 크리에이터 계약 요청 수 중 큰 값이고'}, 모두 없으면 1명으로 셉니다. 운영보드 「계약 인원」을 채우면 실제 인원으로 바뀝니다.`
              + `\n막대: ${segOn ? '진한 토막은 운영 중(운영보드가 섭외 중, 진행 전이어도 시작일이 지난 안건 포함), 옅은 토막은 시작일 전인 곧 시작, 사선 토막은 날짜 없음·정리 필요(종료일이 지났거나 시작일과 종료일이 모두 없는 진행 중, 시작일 없는 곧 시작)입니다. ' : ''}막대 끝이 1인 기준 ${cap}석이고, 넘으면 막대가 꽉 찬 빨강이며 넘은 정도는 %로 봅니다. 미배정과 인계 미지정은 사람이 아니라 막대 없이 인원만 적습니다.`,
            owner: '안건: 운영보드 상태 「섭외 중」, 「진행 전」(곧 시작)과 「진행 중」입니다. 업로드가 끝나 정산 단계로 넘어간 안건은 송금일, 입금일을 기다리는 일이 대부분이라 세지 않습니다.\n담당: 운영보드 「정:」에 적힌 사람이고 여러 명이면 n분의 1, 비어 있으면 미배정입니다. 계약 「담당자(정)」은 계약서를 올린 사람일 수 있어 쓰지 않습니다.',
            now: `지금: 진행 중 + 곧 시작 안건 전부라 빈 석 = 1인 기준 ${cap}석 − 지금 로드입니다.\n${people?.past ? `지난 주 칸: ${md(people.hist?.[0]?.d ?? nowDay)} 이후는 그 주 계산 기록, 그 전은 운영보드 날짜로 다시 계산한 값(당시 상태는 모름).` : '지난 주: 왼쪽 흐린 칸은 그 주 마지막 계산 실행 값입니다(2026-11-29부터 쌓음).'} 맡은 안건이 0이었으면 ${cap}, 그 주 기록에 이름이 없으면 「·」입니다. 운영팀 합계는 기록 있는 사람만 더합니다. 빈 석이 마이너스(초과)인 사람은 0으로 더하고, 지금 초과한 석 수는 합계 줄 지금 로드 칸에 따로 적습니다.`,
            move: '넘기기: 표를 마우스로 끌거나 가로로 스크롤하면 넘어가고, 표를 눌러 고른 뒤 좌우 화살표 키로도 넘깁니다. 「오늘로」를 누르면 돌아옵니다.',
            week: `점유 석: 칸 위 작은 회색 숫자로, 그날에도 업로드 전일 안건(곧 시작 + 진행 중)의 크리에이터 수(반올림, 석 = 크리에이터 1명)입니다. 운영팀 합계 줄은 넘친 몫까지 그대로 더합니다.\n빈 석: 1인 기준 ${cap}석에서 그날에도 업로드 전일 안건(곧 시작 + 진행 중)의 크리에이터 수를 반올림해 뺀 값입니다. 곧 시작 안건은 시작일부터 넣고, 시작일이 지났는데 아직 곧 시작이면 오늘부터, 시작일이 없으면 모든 칸에 넣습니다.\n기간: 안건 기간은 시작일부터 운영보드 종료일(캠페인 종료일), 없으면 계약 종료일까지입니다. 계약 종료일은 운영과 무관하게 길게 잡히기도 해서 시작일 + 60일까지만 셉니다. 둘 다 없으면 시작일 + ${est}일로 추정하고, 추정으로 풀린 인원이 든 칸은 점선 밑줄을 긋습니다(칸에 마우스를 올리면 명수).`,
            late: '이 뒤는 캠페인 종료일이 적힌 안건, 정리 필요, 곧 시작만 잡힌 구간입니다. 아직 보드에 없는 수주는 들어 있지 않습니다.',
            fix: '정리: 종료일이 지났거나 시작일과 종료일이 모두 없는 진행 중 안건의 크리에이터 수입니다. 운영보드 상태가 바뀔 때까지 모든 칸을 차지합니다.\n날짜 없음: 시작일이 없는 곧 시작 안건의 크리에이터 수입니다. 모든 칸에 들어갑니다.\n미상: 인원을 몰라 1명으로 센 안건 수입니다.\n목록: 표 아래 「손볼 것」에 안건별로 있습니다.',
          }} />
      </Panel>
      {fixes.length > 0 && (
        <Panel title="손볼 것" sub="운영보드에서 고치면 다음 아침 계산부터 위 숫자가 맞아집니다">
          {stale.length > 0 && (
            <details id="fix-stale" className="text-sm">
              <summary className="cursor-pointer text-xs text-neutral-400 hover:text-neutral-200">정리 필요 안건 {stale.length}줄 보기(종료일이 지났거나 시작일과 종료일이 모두 없는데 운영보드 상태가 진행 중)</summary>
              <Table head={['담당', '안건', '종료일', '크리에이터']} left={3} cols={nodate.length ? [...COLS, 'auto', 'auto'] : undefined}>
                {stale.map((x, i) => (
                  <tr key={i}>
                    <td className={tdl}>{x.who}</td>
                    <td className={tdl}>{deal(x)}{x.share !== 1 ? ` (${cnt(x.share)})` : ''}</td>
                    <td className={tdl}>{x.end ? <>{x.end}{x.est && tag(estTag)}</> : '없음'}{x.capped && tag('60일 기준')}</td>
                    <td className={td}>{x.heads ? `${x.heads}명` : '미상(1명으로 셈)'}</td>
                  </tr>
                ))}
              </Table>
            </details>
          )}
          {nodate.length > 0 && (
            <details id="fix-nodate" className="text-sm">
              <summary className="cursor-pointer text-xs text-neutral-400 hover:text-neutral-200">시작일 필요 안건 {nodate.length}줄 보기(운영보드 상태가 섭외 중, 진행 전인데 시작일이 없음)</summary>
              <Table head={['담당', '안건', '크리에이터']} left={2} cols={[...COLS, 'auto']}>
                {nodate.map((x, i) => (
                  <tr key={i}>
                    <td className={tdl}>{x.who}</td>
                    <td className={tdl}>{deal(x)}{x.share !== 1 ? ` (${cnt(x.share)})` : ''}</td>
                    <td className={td}>{x.heads ? `${x.heads}명` : '미상(1명으로 셈)'}</td>
                  </tr>
                ))}
              </Table>
            </details>
          )}
          {left.length > 0 && (
            <details id="fix-left" className="text-sm">
              <summary className="cursor-pointer text-xs text-neutral-400 hover:text-neutral-200">지난 7일 자동으로 정산 단계로 넘어간 안건 {left.length}건 보기</summary>
              <Table head={['안건', '담당', '크리에이터', '종료일']} left={2}>
                {left.map((x, i) => (
                  <tr key={i}>
                    <td className={tdl}>{deal(x)}</td>
                    <td className={tdl}>{x.owners.join(', ')}</td>
                    <td className={td}>{x.heads ? `${x.heads}명` : '미상'}</td>
                    <td className={td}>{x.end}</td>
                  </tr>
                ))}
              </Table>
            </details>
          )}
          {unk.length > 0 && (
            <details id="fix-unknown" className="text-sm">
              <summary className="cursor-pointer text-xs text-neutral-400 hover:text-neutral-200">계약 인원 필요 안건 {unk.length}건 보기(계약 인원이 비어 1명 또는 지급 행 수로 셈, 운영보드 「계약 인원」을 채우면 실제 인원으로)</summary>
              <Table head={['담당', '안건', '상태', '기간', ...(srcOn ? ['크리에이터'] : [])]} left={3}>
                {unk.map((x, i) => (
                  <tr key={i}>
                    <td className={tdl}>{x.who.join(', ')}</td>
                    <td className={tdl}>{deal(x)}</td>
                    <td className={tdl}>{x.status}</td>
                    <td className={td}>{x.start || x.end ? <>{`${x.start || '?'} ~ ${x.end || '?'}`}{x.est && tag(estTag)}</> : '없음'}</td>
                    {srcOn && <td className={td}>{x.unknown ? '미상(1명으로 셈)' : `지급 기준 ${x.heads}명`}</td>}
                  </tr>
                ))}
              </Table>
            </details>
          )}
        </Panel>
      )}
    </>
  )
}

const TWIKR_TIP ='트위커 분기 정산을 계약별로 나눈 추정값이 원가에 들어 있어 이 공헌이익은 순위 판단에 쓰지 않습니다.'
const signed = (n: number, f: (n: number) => string) => `${n > 0 ? '+' : ''}${f(n)}`
// 안건 목록: 한 줄에 한 안건, 몫이 1이 아니면 이름 뒤에 몫. 8줄 넘으면 나머지는 접음(JS 없이 details).
// 이름 안의 「 · 」는 앞 글자와 붙여(줄 바꿈 없는 공백) 「·」가 줄 첫머리로 넘어가지 않게
const LIST_MAX = 8
function Items({ xs }: { xs: { code: string; name?: string; share?: number | null }[] }) {
  if (!xs.length) return <p className="text-neutral-500">없음</p>
  const line = (x: (typeof xs)[number], i: number) => (
    <li key={i} className="break-keep">{(x.name || x.code).replace(/ ·/g, '\u00a0·')}{x.share != null && x.share !== 1 ? `(${cnt(x.share)})` : ''}</li>
  )
  return (
    <div className="text-neutral-200">
      <ul className="space-y-0.5">{xs.slice(0, LIST_MAX).map(line)}</ul>
      {xs.length > LIST_MAX && (
        <details className="mt-0.5">
          <summary className="cursor-pointer text-xs text-neutral-400 hover:text-neutral-200">나머지 {xs.length - LIST_MAX}줄 보기</summary>
          <ul className="mt-0.5 space-y-0.5">{xs.slice(LIST_MAX).map(line)}</ul>
        </details>
      )}
    </div>
  )
}

/** 담당자 탭 분기 한 장: 사람과 분기를 고르면 기여, 재계약, 절차, 흐름, 변화. 값은 주간 잡 사람 단면(추이 파일 people)의 석 달 합, 점수와 순위는 없음(설계 261125 결정 4) */
function Quarter({ model, q, people, sel, qt, gen, goneOn }: { model: Model; q: (o: Partial<Search>) => string; people: NonNullable<FunnelTrend['people']> | null; sel?: string; qt?: string; gen?: string; goneOn: (n: string) => string | null }) {
  if (!people?.rows.length || !people.months.length) return <p id="quarter" className="text-sm text-neutral-500">사람 단면은 매일 아침(화~일 06:50, 월 07:00) 계산 뒤 표시됩니다.</p>
  const qs = quarters(people)
  const cq = qt && qs.includes(qt) ? qt : defaultQuarter(people)
  const x = sel ? quarterSheet(people, sel, cq, undefined, model.alias) : null
  const chip = (on: boolean) => `rounded-md px-2 py-0.5 text-xs ${on ? 'bg-neutral-700 text-neutral-50' : 'bg-neutral-800/60 text-neutral-400 hover:text-neutral-200'}`
  const block = 'space-y-2 rounded-lg border border-neutral-800 p-4 text-sm'
  const h3 = 'text-xs font-semibold text-neutral-300'
  const twikr = !!x && x.cur.twikr_est > 0
  // 개인별 성과지표 관리 보류(261208 판단): 참고용 표시, 담당 전체 비중과 하이라키 액션 줄은 숨김
  const held = '개인별 성과지표 관리는 2027년 2분기까지 보류, 참고용'
  return (
    <Panel id="quarter" title={<span className="flex flex-wrap items-center gap-x-2">{x ? `${sel}, ${quarterTitle(people, cq)}` : '분기 한 장'}<AsOf t={gen} /></span>} sub={x ? `계약일 기준 ${x.months.map((m) => `${Number(m.slice(5))}월`).join(', ')} 합. ${held}` : `사람을 고르면 계약일 기준 석 달 합. ${held}`}
      action={x && model.owners.some((o) => o.owner === sel) ? <Link href={q({ tab: 'contracts', o: sel })} className={MORE}>안건 목록 <Arrow /></Link> : undefined}>
      <div className="flex flex-wrap gap-1.5">
        {qs.map((k) => <Link key={k} href={`${q({ sel, qt: k })}#quarter`} className={chip(k === cq)}>{quarterTitle(people, k)}</Link>)}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {people.rows.filter((r) => !goneOn(r.name)).map((r) => <Link key={r.name} href={`${q({ sel: r.name, qt })}#quarter`} className={chip(r.name === sel)}>{r.name}</Link>)}
      </div>
      {people.rows.some((r) => goneOn(r.name)) && (
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs font-semibold text-neutral-500">퇴사자</span>
          {people.rows.filter((r) => goneOn(r.name)).map((r) => (
            <Link key={r.name} href={`${q({ sel: r.name, qt })}#quarter`} className={`${chip(r.name === sel)} opacity-60`}>{r.name} (퇴사 {mdOf(goneOn(r.name)!)})</Link>
          ))}
        </div>
      )}
      {sel && !x && <p className="text-sm text-neutral-500">{sel}: 사람 단면에 없는 이름입니다</p>}
      {x && (
        <div className="space-y-4">
          <div className="grid auto-rows-fr grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="안건 수" value={`${cnt(x.cur.deals)}건`} full={`${x.cur.deals}건`} note="" tipAlign="left" />
            <Tile label="계약 공급가" value={won2(x.cur.supply)} full={won(x.cur.supply)} note="" />
            <Tile label="공헌이익" value={won2(x.cur.contrib)} full={won(x.cur.contrib)} note={twikr ? '트위커 추정 포함' : ''} hint={twikr ? TWIKR_TIP : undefined} />
            <Tile label="재계약" value={won2(x.cur.rep_amt)} side={`${cnt(x.cur.rep_n)}건`} full={won(x.cur.rep_amt)} note="" />
          </div>
          <section className={block}>
            <h3 className={h3}>기여</h3>
            <Table head={['법인', '코드', '몫', '공급가', '공헌이익']} left={2}>
              {x.deals.map((d) => (
                <tr key={d.code}>
                  <td className={tdl}>{d.corp || '-'}{d.twikr && <span className="ml-1.5 inline-flex items-center gap-1 text-xs text-amber-200/90">트위커 추정 포함 <Info text={TWIKR_TIP} /></span>}</td>
                  <td className={tdl}>{d.code}</td>
                  <td className={td} data-sort={d.share ?? undefined}>{d.share == null ? '-' : cnt(d.share)}</td>
                  <Money n={d.supply} />
                  <Money n={d.contrib} />
                </tr>
              ))}
            </Table>
            {!x.deals.length && <p className="text-xs text-neutral-500">이 분기 안건 없음</p>}
          </section>
          {!!x.rep?.length && (
            <section className={block}>
              <h3 className={h3}>재계약</h3>
              <Table head={['법인', '코드', '몫', '금액']} left={2}>
                {x.rep.map((d) => (
                  <tr key={d.code}>
                    <td className={tdl}>{d.corp || '-'}</td>
                    <td className={tdl}>{d.code}</td>
                    <td className={td} data-sort={d.share ?? undefined}>{d.share == null ? '-' : cnt(d.share)}</td>
                    <Money n={d.amt} />
                  </tr>
                ))}
              </Table>
            </section>
          )}
          <div className="grid gap-3 lg:grid-cols-3">
            <section className={block}>
              <h3 className={h3}>절차</h3>
              {([['exc', '절차 예외'], ['late_creator', '사후 크리에이터 계약'], ['blocked', '막힌 지급'], ['margin', '마진 미달']] as const).map(([k, l]) => (
                <div key={k}><p className="text-neutral-400">{l} {cnt(x.proc[k].n)}건</p><Items xs={x.proc[k].items} /></div>
              ))}
            </section>
            <section className={block}>
              <h3 className={`${h3} inline-flex items-center gap-1`}>흐름 <span className="font-normal text-neutral-500">현재 기준</span> <Info text="분기와 상관없이 지금 열려 있는 안건입니다. 본인이 입력하는 상태 값이라 면담 자료로만 봅니다." /></h3>
              <div><p className="text-neutral-400">적체 안건 {cnt(x.open.backlog.n)}건</p><Items xs={x.open.backlog.items} /></div>
              <div><p className="text-neutral-400">열린 안건 {cnt(x.open.open.n)}건</p><Items xs={x.open.open.items} /></div>
            </section>
            <section className={block}>
              <h3 className={h3}>변화</h3>
              {x.prev ? (
                <p className="text-neutral-200">
                  <span className="text-neutral-400">{quarterLabel(x.prevQ)} 대비</span><br />
                  안건 수 {signed(x.cur.deals - x.prev.deals, (n) => `${cnt(n)}건`)}, 계약 공급가 {signed(x.cur.supply - x.prev.supply, won2)}, 공헌이익 {signed(x.cur.contrib - x.prev.contrib, won2)}, 재계약 금액 {signed(x.cur.rep_amt - x.prev.rep_amt, won2)}
                </p>
              ) : <p className="text-neutral-500">{x.prevMonths.length ? '분기 진행 중이라 전 분기와 비교하지 않습니다' : `${quarterLabel(x.prevQ)} 값 없음`}</p>}
            </section>
          </div>
        </div>
      )}
    </Panel>
  )
}

/** 기준 탭 세부 규칙 하나: 접힌 제목, 펼치면 한 줄에 사실 하나씩(인혁 261125 불렛, 261130 카드 11개 벽이 읽기 힘듦 → 1열 접힘) */
function Rule({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <details className="group px-4 py-3">
      <summary className="flex cursor-pointer list-none items-center gap-2 font-medium text-neutral-200 hover:text-neutral-50 [&::-webkit-details-marker]:hidden">
        <span className="text-neutral-500 transition-transform group-open:rotate-90">▸</span>
        {title}
      </summary>
      <ul className="mt-2 list-disc space-y-1 pl-9 text-neutral-400 marker:text-neutral-600">{children}</ul>
    </details>
  )
}
const Sub = ({ children }: { children: React.ReactNode }) => <ul className="mt-1 list-[circle] space-y-1 pl-5">{children}</ul>

// 숫자별 계산 기준 한눈 표(인혁 261130): [항목, 무엇을 셈, 현금 기준, 발생 기준, 부가세, 부가세 이유, 원천세 3.3%]. 세부는 아래 접힌 규칙
const BASIS_TABLE: [string, string, string, string, string, string, string][] = [
  ['매출', '수입 계약 공급가', '입금된 달', '계약일자의 달(없으면 시작일, 첫 입금일)', '제외', '부가세는 고객사에게 받아 세무서에 내는 돈', '-'],
  ['정산', '지급내역 「송금 완료」 지급액', '송금일의 달(없으면 신청일로 어림)', '연결된 수입 계약의 계약일자 달', '제외', '부가세는 매입세액 공제로 돌려받음', '공제 전'],
  ['마진', '공급가 − 연결된 지급', '개요 카드는 매출 − 정산', '개요 카드는 원가 확정 계약만(원가 미확정, 누락 의심, 수출바우처, 지급 덜 붙은 달 제외), 안건 탭은 지급 연결 계약 전체, 계약일자의 달', '제외', '매출과 원가 모두 부가세 뺀 금액끼리', '공제 전'],
  ['매출채권', '입금 전 회차의 남은 금액', '오늘 잔액(기간 무관)', '같음', '포함', '고객사가 실제로 보내야 할 돈', '-'],
  ['미지급금, 보류', '송금 완료 전 지급(보류는 따로)', '오늘 잔액(기간 무관)', '같음', '포함', '실제로 보낼 돈, 원천세도 세무서로 나감', '공제 전'],
  ['자금 캘린더 입금', '입금 예상액(합계 칸)', '입금일, 아직이면 정산일', '기준 무관(날짜별)', '포함', '통장에 들어올 금액', '-'],
  ['자금 캘린더 출금', '실지급액', '상태별 송금일', '기준 무관(날짜별)', '포함', '통장에서 나갈 금액', '공제 후'],
  ['크리에이터 매출 몫', '공급가를 정산금 비중으로 나눔', '고객사가 입금한 회차의 입금일', '계약 기준일', '제외', '계약 공급가를 나눈 값', '-'],
]

function Basis({ model, rates, basis, q }: { model: Model; rates: Rates; basis: Basis; src: Src; q: (o: Partial<Search>) => string }) {
  const g = model.gaps
  const twc = [...new Map(model.receivables.twikr.map((o) => [o.c.id, o.c])).values()] // 입금 전 회차가 남은 트위커 공급 계약(현금 기준 매출에 없음)
  const twSupply = twc.reduce((a, c) => a + (c.supplyKrw ?? 0), 0)
  const nolink = model.contracts.filter(noLinkPaid).length // 안건 st=nolink 보기와 같은 계약
  // 빈칸 점검(인혁 261130: 맨 아래 묻혀 있던 걸 맨 위로, 0건은 숨김). [짧은 이름, 값(0이면 숨김), 금액 문자열, 설명, 이동]
  const checks: [string, number, string, string, string?][] = [
    ['수입 계약에 연결되지 않은 지급', g.unlinked.count, `${g.unlinked.count}행, ${won(g.unlinked.krw)}, 부가세 제외`, `매출 몫과 마진에서 빠집니다.\n송금 완료 ${g.unlinked.count - g.unlinkedOpen.count}행은 닫은 것으로 보고 개요 카드에서 뺍니다.`, '/admin/payouts?v=rows&nc=none'],
    ['원가 누락 의심 계약 (고른 기간)', g.highMargin.missing, `${g.highMargin.missing}건`, `고른 기간에서 마진율 ${HIGH_MARGIN * 100}% 이상(체험단 ${HIGH_MARGIN_TRIAL * 100}% 이상)인 계약입니다.\n예상 원가(원)가 있으면 지급 합계가 그 90% 미만인 계약입니다.`, q({ tab: 'contracts', st: 'cost' })],
    ['입금 뒤 크리에이터 지급이 연결되지 않은 계약 (고른 기간)', nolink, `${nolink}건`, '입금은 됐는데 크리에이터 지급이 하나도 연결되지 않은 계약입니다.\n계약 단위 마진에서 빠집니다.', q({ tab: 'contracts', st: 'nolink' })],
    ['해제 금지, 종결 지급', g.dead.count, `${g.dead.count}행, ${won(g.dead.krw)}`, '종결이거나 비고 맨 윗줄에 해제 금지가 적힌 지급입니다.\n마진과 매출 몫에서 뺍니다.'],
    ['입금일이 하나도 없는 수입 계약', g.noDeposit, `${g.noDeposit}건`, '현금 기준 매출에 아직 들어가지 않습니다.'],
    ['입금 전 회차가 남은 트위커 공급 계약', twc.length, `${twc.length}건, 계약 공급가 ${won(twSupply)}`, '현금 기준 매출: 입금일이나 은행 원장 연결이 있는 회차만 들어갑니다.\n계약일 기준 매출: 입금과 관계없이 계약일의 달에 전액 들어갑니다.\n매출채권: 빠지고 미수 탭에 따로 보입니다.'],
    ['서명 전 계약', g.unsigned, `${g.unsigned}건`, '유니크코드가 없어 모든 집계에서 빠집니다.'],
    ['원가 미확정 계약 (고른 기간)', g.highMargin.pending, `${g.highMargin.pending}건`, '원가 누락 의심과 같은 조건입니다.\n고객 입금 전이거나 마지막 입금분 송금 회차 전이라 송금 신청 전일 수 있습니다.'],
    ['송금일 없이 신청일로 센 송금 완료', g.doneByReq.count, `${g.doneByReq.count}행, ${won(g.doneByReq.krw)}`, '정산을 신청한 달로 어림합니다.'],
    ['송금일, 신청일 모두 없는 송금 완료', g.doneNoDate.count, `${g.doneNoDate.count}행, ${won(g.doneNoDate.krw)}`, '정산에서 빠집니다.'],
    ['공급가가 없는 수입 계약', g.noSupply, `${g.noSupply}건`, '합계에서 빠집니다.'],
    ['날짜가 없는 수입 계약', g.noDay, `${g.noDay}건`, '계약일자, 시작일, 입금일이 모두 없습니다.'],
    ['선금, 잔금을 반반으로 나눈 계약', g.estimatedSplit, `${g.estimatedSplit}건`, '선금, 잔금 금액을 읽지 못해 반반으로 나눴습니다.'],
    ['매출 단가 합이 공급가를 넘는 계약', g.overPriced, `${g.overPriced}건`, '크리에이터 매출 몫을 단가 비율로 줄입니다.'],
    ['환산하지 못한 지급', g.noRate, `${g.noRate}행`, '통화나 지급액이 없습니다.'],
    ['원화 청구액 없는 외화 송금 완료', g.fxNoBilled, `${g.fxNoBilled}행`, '환율로 환산합니다.'],
  ]
  const shown = checks.filter((c) => c[1] > 0)
  const cb = basis === 'contract'
  return (
    <div className="space-y-8 text-sm text-neutral-300">
      {shown.length > 0 && (
        <section className="space-y-3">
          <h2 className="font-semibold text-neutral-100">지금 볼 것 <span className="ml-1 text-xs font-normal text-neutral-500">집계에서 빠지거나 어림한 데이터, 0건은 숨김. 「고른 기간」 표시가 없는 줄은 전체 기간</span></h2>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {shown.map(([label, , val, tip, href]) => {
              const body = (
                <>
                  <span className="flex min-w-0 items-center gap-1.5 text-neutral-400">
                    <span className="break-keep">{label}</span>
                    <Info text={tip} />
                  </span>
                  <span className="flex shrink-0 items-center gap-1 font-medium text-neutral-100">{val}{href && <Arrow />}</span>
                </>
              )
              const cls = 'flex items-center justify-between gap-3 rounded-lg border border-neutral-800 bg-neutral-900 px-3.5 py-2.5'
              return href ? <Link key={label} href={href} className={`${cls} hover:bg-neutral-800/60`}>{body}</Link> : <div key={label} className={cls}>{body}</div>
            })}
          </div>
        </section>
      )}

      <section className="space-y-2">
        <h2 className="font-semibold text-neutral-100">계산 기준</h2>
        <p className="text-xs text-neutral-500">손익(매출, 정산, 마진)은 부가세 제외, 잔액과 통장 금액은 부가세 포함입니다. 지금 보는 기준: {cb ? '계약일 기준' : '현금 기준(입금일, 송금일)'}</p>
        <Table head={['항목', '무엇을 셈', cb ? '현금 기준' : '현금 기준 (지금)', cb ? '계약일 기준 (지금)' : '계약일 기준', '부가세', '원천세 3.3%']} left={6}>
          {BASIS_TABLE.map(([k, what, cash, acc, vat, why, wh]) => (
            <tr key={k}>
              <td className={`${tdl} font-medium text-neutral-100`}>{k}</td>
              <td className={tdl}>{what}</td>
              <td className={`${tdl} ${cb ? 'text-neutral-500' : ''}`}>{cash}</td>
              <td className={`${tdl} ${cb ? '' : 'text-neutral-500'}`}>{acc}</td>
              <td className={tdl}>{vat}<span className="block text-xs text-neutral-500">{why}</span></td>
              <td className={tdl}>{wh}</td>
            </tr>
          ))}
        </Table>
      </section>

      <section className="space-y-2">
        <h2 className="font-semibold text-neutral-100">세부 규칙 <span className="ml-1 text-xs font-normal text-neutral-500">눌러서 펼침</span></h2>
        <div className="divide-y divide-neutral-800 rounded-xl border border-neutral-800 bg-neutral-900">
        <Rule title="매출">
          <li>수입 계약 공급가(부가세 제외)를 셉니다.</li>
          <li>현금 기준: 입금된 달에 셉니다.</li>
          <li>입금일은 노션 계약 DB 선금, 잔금 입금일입니다. 은행 원장에서 공급가를 따로 받은 것으로 맞춘 입금은 그 은행 입금일입니다.</li>
          <li>계약일 기준: 계약일자(없으면 시작일, 첫 입금일)의 달에 공급가 전액을 셉니다.</li>
          <li>선금+잔금 계약은 금액 비율로 나눕니다.</li>
          <li>P- 지출 계약은 빠집니다.</li>
          <li>노션 계약 DB 계약만 셉니다. 운영 대시보드 시트 계약은 노션과 겹쳐 매출채권이 두 번 잡혀서 합치지 않습니다.</li>
          <li>트위커 공급 계약 매출도 일반 계약과 같게 셉니다. 현금 기준은 입금일이나 은행 원장 연결이 있는 회차만, 계약일 기준은 입금과 관계없이 계약일의 달에 전액 들어갑니다.</li>
          <li>트위커 공급 계약은 매출채권에서 빠지고 미수 탭에 따로 보입니다.</li>
        </Rule>

        <Rule title="정산">
          <li>지급내역 「송금 완료」 행의 지급액(부가세 제외, 원천징수 전)을 셉니다.</li>
          <li>현금 기준: 송금일의 달에 셉니다.</li>
          <li>송금일이 없는 행(모인을 거치지 않는 원화 송금)은 은행 송금일이 들어오기 전까지 송금 요청일(신청일)의 달로 어림합니다.</li>
          <li>계약일 기준: 계약일자의 달에 그 계약에 연결된 지급을 셉니다. 종결과 해제 금지 보류는 뺍니다.</li>
          <li>수입 계약에 연결되지 않은 지급은 계약일 기준 정산에서 빠집니다.</li>
        </Rule>

        <Rule title="마진">
          {sentences(marginHint(basis === 'contract')).map((s) => <li key={s}>{s}</li>)}
          <li>계약일자가 없으면 시작일, 첫 입금일로 기간을 고릅니다.</li>
          <li>{cb ? '개요 마진 카드와 ' : ''}개요 구간별 마진율, 담당자별 마진율은 원가 확정 계약만 셉니다. 원가 미확정, 원가 누락 의심, 수출바우처 계약과 지급이 덜 붙은 달(하이라키 지도가 「지급 덜 붙음」으로 표시한 달, 이번 달부터)의 계약을 뺍니다. 캐파와 담당 탭 마진, 마진율도 같은 원가 확정 계약만 셉니다. 안건 탭 마진율은 지급이 연결된 계약 전체입니다(크리에이터 지급 없음 계약은 원가 0).</li>
          {basis !== 'contract' && <li>지급이 하나도 연결되지 않은 계약은 매출에는 들고 마진에는 들지 않아, 매출 − 정산이 마진과 다릅니다.</li>}
        </Rule>

        <Rule title="매출채권">
          <li>기간과 관계없는 현재 잔액이고 부가세 포함입니다.</li>
          <li>입금 전 회차의 합계(합계 칸이 비면 공급가)에서 은행 원장에 일부 입금(공급가, 부가세)으로 붙은 금액을 뺀 남은 금액입니다.</li>
          <li>수출바우처는 기관이 낼 공급가와 고객사가 따로 낼 부가세(부가세 칸, 없으면 공급가 10%)를 나눠 셉니다.</li>
          <li>고객사 부가세는 입금됐거나 정산일이 지난 회차 몫만 지금 받을 돈이고, 나머지는 다음 회차 정산일에 둡니다.</li>
          <li>2025년 전 수출바우처 계약은 고객사 부가세 줄을 만들지 않습니다(은행 원장이 2025-01-02부터라 입금을 확인할 수 없음).</li>
        </Rule>

        <Rule title="미지급금, 보류">
          <li>기간과 관계없는 현재 잔액이고 부가세 포함입니다.</li>
          <li>송금 완료도 보류도 아닌 지급입니다.</li>
          <li>세금계산서 VAT 포함은 지급액, VAT 별도는 부가세를 더한 금액, 사업소득은 원천세 공제 전 금액입니다.</li>
          <li>보류는 따로 보이고, 마진에서는 원가에 들어갑니다.</li>
          <li>비고 맨 윗줄(최신 판단)에 「보류 해제 금지」, 「다시 보내지 말 것」, 「지급 아님」이 적힌 보류(중복, 반송 종결)는 원가와 크리에이터 매출 몫에서 빠집니다.</li>
          <li>「확인 전」 조건이 붙은 해제 금지는 이미 나갔을 수 있어 원가에 둡니다.</li>
        </Rule>

        <Rule title="원화 환산">
          <li>외화 지급: 모인 원화 청구액이 있으면 그 값, 없으면 환율로 셉니다.</li>
          <li>외화 계약 공급가: 입금된 몫은 입금일 환율(유럽중앙은행 기준환율), 입금 전 몫과 매출채권은 지금 환율로 셉니다.</li>
          <li>계약일 기준 매출은 계약 기준일 환율로 셉니다.</li>
          <li>지금 환율: 1엔 {rates.JPY.toFixed(4)}원, 1달러 {rates.USD.toFixed(1)}원, 1위안 {rates.CNY.toFixed(2)}원 ({rates.source}, {rates.at})</li>
        </Rule>

        <Rule title="자금 캘린더: 입금">
          <li>실제 입금 예상액(합계 칸: 공급가 + 부가세)입니다.</li>
          <li>영세율과 엔화는 부가세가 없고, 엔화는 환율로 환산합니다.</li>
          <li>합계가 빈 계약은 공급가로 대신하고 「합계 없음」을 표시합니다.</li>
          <li>입금된 회차는 입금일, 아직이면 정산일(입금 예정일)에 둡니다.</li>
          <li>은행 원장에 일부 입금이 있으면 그 금액을 뺀 남은 금액입니다.</li>
          <li>수출바우처는 기관 입금을 공급가로, 고객사 부가세를 「부가세(고객사)」로 따로 둡니다.</li>
        </Rule>

        <Rule title="자금 캘린더: 출금">
          <li>금액은 실지급액입니다.
            <Sub>
              <li>원화 사업소득 3.3% 행은 공제 뒤 금액</li>
              <li>외화는 모인 원화 청구액이나 환율 환산</li>
              <li>세금계산서 VAT 별도는 부가세를 더함, VAT 칸이 비면 지급액 그대로</li>
              <li>공제한 원천세를 세무서에 내는 출금은 달력에 없음</li>
            </Sub>
          </li>
          <li>날짜는 상태별로 정합니다. 송금일은 그 달 마지막 평일이고, 공휴일은 따지지 않습니다.
            <Sub>
              <li>송금 완료: 송금일</li>
              <li>모인 접수, 원화 이체 대기: 송금 요청일(없으면 오늘)이 든 달의 송금일</li>
              <li>송금 가능: 노션 「송금 예정일」, 없으면 이번 회차 송금일(송금일 3영업일 전 묶음 생성일이 지났으면 다음 달)</li>
              <li>대기(서류·계좌, 고객사 입금 완료): 송금 가능과 같음</li>
              <li>대기(고객사 입금 전): 노션 「송금 예정일」, 없으면 입금 예정일(지났으면 오늘)이 든 달의 다음 달 송금일</li>
            </Sub>
          </li>
          <li>비고에 「송금 예정일 임의」가 있으면 그 날을 쓰고 목록에 표시합니다.</li>
          <li>모인 접수와 원화 이체 대기는 「송금 진행 중」이라 날짜가 지나도 지남으로 보지 않습니다.</li>
        </Rule>

        <Rule title="자금 캘린더: 색과 빠지는 것">
          <li>출금 예정(송금 가능, 송금 진행 중, 대기, 서류·계좌 대기)은 달력에서 회색 한 줄로 합칩니다. 구분은 아래 안건별 목록의 상태 칸에 있습니다.</li>
          <li>계약 비고에 「정산일 임의」가 있는 계약(정산일을 몰라 임의로 넣은 날, 수출바우처는 계약월 +2달 말일)은 그 입금 예정과 따르는 대기 출금을 진한 회색으로 따로 보입니다.</li>
          <li>정산일 임의도 날이 지나면 「예정일 지남」으로 봅니다.</li>
          <li>봇 광고주 계약이 서명 전(코드 없음)이면 그 정산일에 회색으로 따로 보이고 입금 예정 합계에서 뺍니다.</li>
          <li>막힌 사유가 사람이 풀어야 하는 것(출금 확인, 계약서, 문서, 업로드, 계좌 등)인 지급은 출금 예정에서 뺍니다. 사유가 지워지면 다시 넣습니다.</li>
          <li>보류, 예정일을 정할 수 없는 행, 송금일 없는 송금 완료는 빠집니다.</li>
          <li>입금 약속일 칸은 아직 없습니다.</li>
        </Rule>

        <Rule title="자금 캘린더: 월 누적 줄">
          <li>월초 0원에서 그날까지 입금 − 출금 누적입니다. 통장 잔액이 아니고 달마다 0에서 다시 시작합니다.</li>
          <li>입금은 입금됨과 입금 예정, 출금은 달력에 잡힌 것을 넣습니다.</li>
          <li>예정일 지남, 정산일 임의(입금, 출금 모두), 서명 전 계약은 넣지 않습니다.</li>
          <li>검색과 필터와 관계없이 그 달 전체로 셉니다.</li>
        </Rule>

        <Rule title="크리에이터 탭">
          <li>매출 몫: 계약 공급가를 정산금 비중으로 나눈 값입니다(부가세 제외, 계약 공급가와 같은 통화).</li>
          <li>지급내역 「매출 단가」가 있는 행은 그 값을 씁니다.</li>
          <li>현금 기준은 고객사가 입금한 회차만 입금일로 고릅니다. 입금 전 몫은 빠집니다.</li>
          <li>계약일 기준은 계약일자(없으면 시작일, 첫 입금일)로 고릅니다.</li>
          <li>크리에이터 지급이 없는 계약만큼 개요 매출보다 적습니다.</li>
          <li>수입 계약에 연결되지 않은 지급은 정산에만 들어가고 매출 몫은 없습니다.</li>
          <li>공급가 0원 계약의 지급은 매출 몫 없이 원가로만 들어가고, 현금 기준이면 송금한 달에 셉니다.</li>
          <li>마진율은 매출 몫이 있는 지급끼리만 짝짓습니다.</li>
          <li>정산 합계는 상태와 관계없고, 송금일이 없으면 요청일이나 계약일로 기간을 골라 개요의 정산과 합이 다릅니다.</li>
        </Rule>
        </div>
      </section>
    </div>
  )
}

const CAL_STATE: Record<CalItem['kind'], Record<CalItem['state'], string>> = {
  in: { done: '입금됨', flight: '-', due: '입금 예정', wait: '-', late: '입금 예정일 지남', guess: '입금 예정(정산일 임의)', unsigned: '입금 예정(서명 전)', docs: '-', paid: '-', plan: '-', recur: '-', expense: '-', arrears: '-', taxdue: '-' },
  out: { done: '송금 완료', flight: '송금 진행 중', due: '송금 가능(고객사 입금 완료)', wait: '고객사 입금 전', late: '출금 예정일 지남', guess: '고객사 입금 전(정산일 임의)', unsigned: '-', docs: '서류·계좌 대기(고객사 입금 완료)', paid: '고정비(은행 원장)', plan: '고정비 추정(석 달 중앙값)', recur: '정기지출(결제일)', expense: '개인지출 정산(승인 다음 달 10일)', arrears: '체납(납부일 미정)', taxdue: '세금(납기일)' },
}
// 개요와 같은 뜻: 들어온 돈 파랑, 나간 돈 주황, 예정은 입출금 모두 회색(칸의 +, − 부호로 구분), 예정일 지남 빨강(261116 감사, 전엔 입금 초록, 출금 파랑)
const DUE = COLOR.due
const GUESS = COLOR.guess
const UNSIGNED = COLOR.unsigned
const CAL_COLOR: Record<CalItem['kind'], Record<CalItem['state'], string>> = {
  in: { done: REV, flight: DUE, due: DUE, wait: DUE, late: ALERT, guess: GUESS, unsigned: UNSIGNED, docs: DUE, paid: REV, plan: DUE, recur: DUE, expense: DUE, arrears: DUE, taxdue: DUE },
  // 출금 예정은 송금 준비 상태(입금 전, 서류·계좌 대기 등)를 색으로 나누지 않음, 구분은 목록 상태 칸에만(Leo 261107 「경영 가시성에 도움 안 됨」)
  out: { done: SET, flight: DUE, due: DUE, wait: DUE, late: ALERT, guess: GUESS, unsigned: DUE, docs: DUE, paid: SET, plan: DUE, recur: DUE, expense: DUE, arrears: ALERT, taxdue: DUE },
}
const CAL_LINES: [CalItem['kind'], CalItem['state'][], string][] = [
  ['in', ['done'], '입금'], ['in', ['due'], '입금 예정'], ['in', ['late'], '입금 예정일 지남'], ['in', ['guess'], '입금 예정(정산일 임의)'], ['in', ['unsigned'], '입금 예정(서명 전)'],
  ['out', ['done'], '출금'], ['out', ['flight', 'due', 'wait', 'docs'], '출금 예정'], ['out', ['late'], '출금 예정일 지남'], ['out', ['guess'], '출금 예정(정산일 임의)'], ['out', ['paid'], '고정비'], ['out', ['plan'], '고정비 추정'], ['out', ['recur'], '정기지출'], ['out', ['expense'], '개인지출 정산'], ['out', ['arrears'], '체납(납부일 미정)'], ['out', ['taxdue'], '세금(납기일)'],
]

const LIST = 'cal-list'
// 정상 흐름이 아닌 상태(서명 전, 서류·계좌 대기, 아직 안 지난 정산일 임의)는 날이 지나도 색을 바꾸지 않고 「예정일 지남」 글자만 붙임(Leo 261026). 입금 쪽 정산일 임의는 지나면 late(인혁 261120)
const ODD: CalItem['state'][] = ['guess', 'unsigned', 'docs']
// 세금 납기 행은 날짜와 중복 의심을 상태 글자에(인혁 261216)
const stateText = (x: CalItem) => x.state === 'taxdue' ? `세금(납기 ${+x.date.slice(5, 7)}/${+x.date.slice(8)}${x.dup ? ', 중복 의심' : ''})` : CAL_STATE[x.kind][x.state]
const Overdue = ({ show, short }: { show: boolean; short?: boolean }) => (show ? <span style={{ color: ALERT }}>{short ? ' 지남' : ', 예정일 지남'}</span> : null)
const notion = (id: string) => `https://www.notion.so/${id.replace(/-/g, '')}`
/** 안건 칸 이름: 입금은 계약 노션(시트 행은 계약 탭), 출금은 크리에이터 상세 + 지급 ID(지급내역 노션) */
function CalTitle({ x, q }: { x: CalItem; q: (o: Partial<Search>) => string }) {
  if (x.fixed) return <span className="text-neutral-200">{x.title}</span> // 고정비 줄: 분류 합계만, 이름 없음
  if (x.kind === 'in' && x.notionId) return <a href={notion(x.notionId)} target="_blank" className={LINK} title="노션 열기">{x.title}</a>
  const href = x.kind === 'out' ? q({ tab: 'creators', y: 'all', m: undefined, sel: x.creator ?? x.title }) : x.contractId ? q({ tab: 'contracts', y: 'all', m: undefined, sel: x.contractId }) : null
  const name = href ? <Link href={href} className={LINK}>{x.title}</Link> : <span className="text-neutral-200">{x.title}</span>
  return x.pay ? <>{name} <a href={notion(x.pay.id)} target="_blank" className="text-xs text-neutral-400 underline-offset-2 hover:text-neutral-200 hover:underline" title="지급내역 노션 열기">#{x.pay.pid ?? '지급'}</a></> : name
}
/** 안건 칸 회색 줄: 계약 코드(누르면 계약 노션, 시트 행은 계약 탭), 예외 메모. 상태는 상태 칸에 */
function CalSub({ x, q }: { x: CalItem; q: (o: Partial<Search>) => string }) {
  const cls = 'underline decoration-neutral-700 underline-offset-2 hover:text-neutral-200'
  const code = x.code && x.notionId ? <a href={notion(x.notionId)} target="_blank" className={cls} title="노션 열기">{x.code}</a> : x.code && x.contractId ? <Link href={q({ tab: 'contracts', y: 'all', m: undefined, sel: x.contractId })} className={cls}>{x.code}</Link> : x.code
  if (!code && !x.sub) return null
  return <span className="block break-words text-xs text-neutral-500">{code}{code && x.sub ? ', ' : ''}{x.sub}</span>
}
/** 캘린더 칸(모바일): 만원 단위 숫자만, 1억 이상은 억 */
const man = (n: number) => (n >= 1e8 ? `${(n / 1e8).toFixed(1)}억` : n < 1e4 ? '<1' : Math.round(n / 1e4).toLocaleString('ko-KR'))

/** 자금 캘린더: 날짜별 들어오고 나가는 돈, 아래 표는 그 달 안건별 입출금 전체(날짜를 누르면 그날만, 안건명 검색) */
function Calendar({ items, ym: cur, today, sel, q, f, s = 'date', k, st, overdue, blocked, part }: { part?: 'grid' | 'list'; items: CalItem[]; ym: string; today: string; sel?: string; q: (o: Partial<Search>) => string; f?: string; s?: string; k?: string; st?: string; overdue?: { krw: number; n: number; href: string }; blocked?: { n: number; krw: number } }) {
  const [y, m] = cur.split('-').map(Number)
  const lead = new Date(Date.UTC(y, m - 1, 1)).getUTCDay() // 일요일 0
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate()
  const byDay = new Map<string, CalItem[]>()
  for (const x of items) byDay.set(x.date, [...(byDay.get(x.date) ?? []), x])
  const bal = dailyBalance(items, cur) // 검색, 필터와 무관하게 그 달 전체
  // 맨 위 결론 한 문장: 월 누적이 가장 낮은 날과 월말 값(날짜 칸을 훑어야 보이는 것만)
  const lo = bal.reduce((i, b, j) => (b < bal[i] ? j : i), 0)
  const minus = (b: number) => `${b < 0 ? '−' : ''}${won2(Math.abs(b))}` // 날짜 칸과 같은 표기
  const sum = (xs: CalItem[], kind: CalItem['kind'], states: CalItem['state'][]) => xs.filter((x) => x.kind === kind && states.includes(x.state)).reduce((a, x) => a + x.krw, 0)
  const lateOut = sum(items, 'out', ['late']) // 예정일 지난 출금은 월 누적에서 빠져 결론이 좋아 보이므로 그 금액을 같은 문장에
  const balText = `${cur === today.slice(0, 7) ? '이번 달' : `${m}월`} 월 누적은 ${bal[lo] < 0 ? `${m}/${lo + 1}에 ${minus(bal[lo])}까지 내려가고` : '마이너스로 내려가지 않고'} ${minus(bal[days - 1])}에 끝납니다${lateOut > 0 ? `(예정일이 지났는데 나가지 않은 출금 ${won2(lateOut)}은 뺀 값)` : ''}.`
  const go = (yy: number, mm: number, d?: string) => q({ y: String(yy), m: String(mm), d })
  const [py, pm] = m === 1 ? [y - 1, 12] : [y, m - 1]
  const [ny, nm] = m === 12 ? [y + 1, 1] : [y, m + 1]
  const day = sel?.startsWith(cur) ? sel : undefined
  const pool = (day ? (byDay.get(day) ?? []) : items).filter((x) => hit(f, x.title, x.code, x.sub))
  const sk = (x: CalItem) => `${x.kind}.${x.state}`
  const byKind = pool.filter((x) => !k || x.kind === k)
  const rows = sortRows(byKind.filter((x) => !st || sk(x) === st), s, {
    date: (x) => x.date, title: (x) => x.title, kind: (x) => x.kind, state: (x) => CAL_STATE[x.kind][x.state], krw: (x) => x.krw,
  })
  const here = (o: Partial<Search>) => `${q({ y: String(y), m: String(m), d: day, ...o })}#${LIST}`
  // 합계는 보이는 행(검색, 필터 적용) 기준. 입금과 출금은 따로 더함
  const tot = (kind: CalItem['kind']) => { const xs = rows.filter((x) => x.kind === kind); return { n: xs.length, krw: xs.reduce((a, x) => a + x.krw, 0) } }
  const [tin, tout] = [tot('in'), tot('out')]
  const states = [...new Map(byKind.map((x) => [sk(x), x])).values()]
  const [inLate, inGuess, unsigned] = [sum(items, 'in', ['late']), sum(items, 'in', ['guess']), sum(items, 'in', ['unsigned'])]
  const [outLate, outGuess] = [lateOut, sum(items, 'out', ['guess'])]
  return (
    <div className="space-y-4">
      {part !== 'list' && <>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <Link href={go(py, pm)} aria-label="이전 달" className="inline-flex h-8 w-8 items-center justify-center rounded-md text-neutral-300 hover:bg-neutral-800 hover:text-neutral-100"><ChevronLeft className="h-4 w-4" aria-hidden /></Link>
          <h2 className="text-base font-semibold text-neutral-100">{y}년 {m}월</h2>
          <Link href={go(ny, nm)} aria-label="다음 달" className="inline-flex h-8 w-8 items-center justify-center rounded-md text-neutral-300 hover:bg-neutral-800 hover:text-neutral-100"><ChevronRight className="h-4 w-4" aria-hidden /></Link>
        </div>
        <div className="space-y-1 text-xs">
          <div className="flex flex-wrap items-center gap-x-2"><span className="w-8 text-neutral-500">입금</span><Legend items={[['입금', REV], ['입금 예정', DUE], ['서명 전 계약', UNSIGNED]]} /></div>
          <div className="flex flex-wrap items-center gap-x-2"><span className="w-8 text-neutral-500">출금</span><Legend items={[['출금', SET], ['출금 예정', DUE]]} /></div>
          <div className="flex flex-wrap items-center gap-x-2"><span className="w-8 text-neutral-500">공통</span><Legend items={[['예정일 지남', ALERT], ['정산일 임의', GUESS]]} /><span className="inline-flex items-center gap-1 text-neutral-300"><span aria-hidden className="inline-block h-px w-3 bg-neutral-500" />월 누적<Info align="right" text="날짜 칸 아래 줄. 월초 0원에서 그날까지 입금 − 출금 누적입니다(통장 잔액 아님). 출금에는 은행 원장 고정비(추정 포함)가 들어갑니다. 예정일 지남, 정산일 임의, 서명 전 계약은 빼고 셉니다." /></span></div>
          <p className="text-neutral-500">날짜를 누르면 아래에 그날 안건이 나옵니다</p>
        </div>
      </div>
      {bal.some((b) => b !== 0) && <p className="text-sm text-neutral-200">{balText}</p>}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-5">
        <Card label="입금" value={won2(sum(items, 'in', ['done']))} note="부가세 포함, 입금일(노션 계약 DB). 공급가, 부가세를 나눠 받은 회차는 은행 입금일별로" />
        <Card label="입금 예정" value={won2(sum(items, 'in', ['due', 'late', 'guess']))} note={`부가세 포함${inLate > 0 ? `, 그중 예정일 지남 ${won2(inLate)}` : ''}${inGuess > 0 ? `, 정산일 임의 ${won2(inGuess)}(월 누적에는 뺌)` : ''}.${unsigned > 0 ? ` 서명 전 계약 ${won2(unsigned)}은 합계 밖.` : ''}`} />
        <Card label="출금" value={won2(sum(items, 'out', ['done']))} note="실지급액(3.3% 공제 뒤), 송금일" />
        <Card label="출금 예정" value={won2(sum(items, 'out', ['flight', 'due', 'wait', 'late', 'guess', 'docs']))} note={`실지급액${outLate > 0 ? `, 그중 예정일 지남 ${won2(outLate)}` : ''}${outGuess > 0 ? `, 정산일 임의 ${won2(outGuess)}(월 누적에는 뺌)` : ''}. 보류와 사람 확인으로 막힌 행은 뺌${blocked?.n ? `(막힌 ${blocked.n}건 ${won2(blocked.krw)}은 정산 마스터에)` : ''}`} />
        <Card label="고정비" value={won2(sum(items, 'out', ['paid', 'plan', 'recur', 'expense', 'arrears', 'taxdue']))} note={`급여·4대보험, 카드, 세금, 대출, 운영비(은행 원장 분류, 합계만). 원장 마지막 날까지 실제${sum(items, 'out', ['arrears']) > 0 ? `, 세금, 4대보험 체납 ${won2(sum(items, 'out', ['arrears']))}은 납부일 미정이라 오늘` : ''}${sum(items, 'out', ['taxdue']) > 0 ? `, 세금 ${won2(sum(items, 'out', ['taxdue']))}은 경영지원 지급 DB 납기일` : ''}${sum(items, 'out', ['recur']) > 0 ? `, 그 뒤 임대료 같은 정기지출 ${won2(sum(items, 'out', ['recur']))}은 정기지출 항목 결제일, 예상 금액` : ''}${sum(items, 'out', ['expense']) > 0 ? `, 개인지출 정산 ${won2(sum(items, 'out', ['expense']))}은 승인 다음 달 10일 급여일` : ''}${sum(items, 'out', ['plan']) > 0 ? `, 나머지 ${won2(sum(items, 'out', ['plan']))}은 닫힌 석 달 월 합계 중앙값 추정(세금은 작년 같은 달)` : ''}`} />
      </div>
      {overdue && overdue.n > 0 && cur === today.slice(0, 7) && <p className="text-xs"><Link href={overdue.href} className="text-red-400 underline-offset-2 hover:underline">예정일이 지난 매출채권 전체(기간 무관) {won2(overdue.krw)}, {overdue.n}건</Link></p>}
      <div className="overflow-hidden rounded-xl border border-neutral-800">
        <div className="grid grid-cols-7 bg-neutral-900 text-center text-xs text-neutral-500">
          {['일', '월', '화', '수', '목', '금', '토'].map((d) => (
            <div key={d} className="py-2">{d}</div>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-px border-t border-neutral-800 bg-neutral-800">
          {Array.from({ length: lead }, (_, i) => (
            <div key={`e${i}`} className="bg-neutral-950" />
          ))}
          {Array.from({ length: days }, (_, i) => {
            const date = `${cur}-${String(i + 1).padStart(2, '0')}`
            const xs = byDay.get(date) ?? []
            const b = bal[i]
            const [gin, gout] = [sum(xs, 'in', ['guess']), sum(xs, 'out', ['guess'])]
            return (
              <Link key={date} href={date === day ? go(y, m) : `${go(y, m, date)}#${LIST}`} className={`flex min-h-16 flex-col space-y-1 bg-neutral-900 p-1 text-[11px] sm:min-h-32 sm:space-y-1.5 sm:p-2.5 sm:text-sm hover:bg-neutral-800/70 ${date === sel ? 'rounded-xl ring-2 ring-inset ring-sky-500' : ''}`}>
                <span className={`self-start ${date === today ? 'rounded bg-neutral-100 px-1 font-semibold text-neutral-900' : 'text-neutral-500'}`}>{i + 1}</span>
                {CAL_LINES.map(([kind, states, label]) => {
                  const k = sum(xs, kind, states)
                  return k > 0 && <span key={label} className="block break-keep tabular-nums leading-snug" style={{ color: CAL_COLOR[kind][states[0]] }} title={`${label} ${won(k)}`}>{kind === 'in' ? '+' : '−'}<span className="sm:hidden">{man(k)}{states.some((s) => s === 'guess' || s === 'unsigned') ? '*' : ''}</span><span className="hidden sm:inline"> {won2(k)}{states.includes('guess') ? ' 임의' : states.includes('unsigned') ? ' 서명 전' : states.includes('late') ? (kind === 'in' ? ' 입금 예정일 지남' : ' 출금 예정일 지남') : states.includes('arrears') ? ' 체납' : states.includes('taxdue') ? ' 세금 납기' : ''}</span><Overdue show={date < today && xs.some((x) => x.kind === kind && states.includes(x.state) && ODD.includes(x.state))} short /></span>
                })}
                <span className="mt-auto block border-t border-neutral-700 pt-1 tabular-nums leading-snug" style={{ color: b < 0 ? ALERT : 'var(--color-neutral-300)' }} title={`월 누적(월초 0 기준) ${won(b)}`}>
                  {b < 0 ? '−' : ''}<span className="sm:hidden">{b === 0 ? '0' : man(Math.abs(b))}</span><span className="hidden sm:inline">{b === 0 ? '0원' : won2(Math.abs(b))} 월 누적{(gin > 0 || gout > 0) && <> <Info up align={(lead + i) % 7 >= 4 ? 'right' : 'left'} text={`정산일 임의는 월 누적에 넣지 않았습니다.${gin > 0 ? ` 입금 +${won2(gin)}` : ''}${gout > 0 ? ` 출금 −${won2(gout)}` : ''}`} /></>}</span>
                </span>
              </Link>
            )
          })}
          {Array.from({ length: (7 - ((lead + days) % 7)) % 7 }, (_, i) => <div key={`t${i}`} className="bg-neutral-950" />)}
        </div>
      </div>
      <p className="text-xs text-neutral-500 sm:hidden">칸 금액 단위는 만원이고, 줄 아래 숫자는 월 누적입니다. *는 정산일 임의 또는 서명 전입니다.</p>
      </>}
      {part !== 'grid' && <>
      <section id={LIST} className="scroll-mt-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-sm font-semibold text-neutral-100">
            {day ?? `${m}월 전체`} 안건별 입출금
            {day && <Link href={`${go(y, m)}#${LIST}`} className="ml-2 text-xs font-normal text-neutral-400 hover:text-neutral-200">월 전체 보기</Link>}
          </h3>
          <SearchBox q={q} f={f} n={rows.length} total={(day ? byDay.get(day) ?? [] : items).filter((x) => (!k || x.kind === k) && (!st || sk(x) === st)).length} placeholder="안건, 크리에이터" anchor={LIST} />
        </div>
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          {([[undefined, '전체'], ['in', '입금'], ['out', '출금']] as const).map(([v, l]) => (
            <Link key={l} href={here({ k: v, st: undefined })} className={chip(k === v)}>{l}</Link>
          ))}
          <span className="mx-1 text-neutral-700">|</span>
          <Link href={here({ st: undefined })} className={chip(!st)}>상태 전체</Link>
          {states.map((x) => (
            <Link key={sk(x)} href={here({ st: st === sk(x) ? undefined : sk(x) })} className={chip(st === sk(x))}>
              {CAL_STATE[x.kind][x.state]} {byKind.filter((r) => sk(r) === sk(x)).length}
            </Link>
          ))}
        </div>
        {rows.length ? (<>
          <ul className="divide-y divide-neutral-800 rounded-xl border border-neutral-800 sm:hidden">
            {rows.map((x, i) => (
              <li key={i} className="flex items-start justify-between gap-3 px-3 py-2.5 text-sm">
                <div className="min-w-0">
                  <span className="block text-xs tabular-nums text-neutral-500">{x.date} {x.kind === 'in' ? '입금' : '출금'}</span>
                  <CalTitle x={x} q={q} />
                  <CalSub x={x} q={q} />
                </div>
                <div className="shrink-0 text-right">
                  <span className="block tabular-nums text-neutral-100">{x.kind === 'in' ? '+' : '−'}{won(x.krw)}</span>
                  <span className="block text-xs text-neutral-400"><span style={x.state === 'late' || x.state === 'arrears' ? { color: ALERT } : undefined}>{['guess', 'unsigned', 'arrears', 'taxdue'].includes(x.state) ? stateText(x) : CAL_STATE[x.kind][x.state].replace(/\(.*\)/, '')}</span><Overdue show={ODD.includes(x.state) && x.date < today} /></span>
                </div>
              </li>
            ))}
            <li className="flex justify-between gap-3 px-3 py-2.5 text-sm text-neutral-100">
              <span>합계 {rows.length}건</span>
              <span className="text-right tabular-nums">{tin.n > 0 && <span className="block">입금 {tin.n}건 +{won(tin.krw)}</span>}{tout.n > 0 && <span className="block">출금 {tout.n}건 −{won(tout.krw)}</span>}</span>
            </li>
          </ul>
          <div className="hidden sm:block">
          <Table head={['날짜', '안건', '구분', '상태', '금액']} left={4} pin
            sort={{ keys: ['date', 'title', 'kind', 'state', 'krw'], cur: s, href: (v) => here({ s: v }) }}
            foot={
              <tr>
                <td className={tdl} colSpan={2}>합계 {rows.length}건</td>
                <td className={tdl}>{tin.n > 0 && <span className="block">입금 {tin.n}건</span>}{tout.n > 0 && <span className="block">출금 {tout.n}건</span>}</td>
                <td className={td} />
                <td className={`${td} tabular-nums`}>{tin.n > 0 && <span className="block">{won(tin.krw)}</span>}{tout.n > 0 && <span className="block">{won(tout.krw)}</span>}</td>
              </tr>
            }>
            {rows.map((x, i) => (
              <tr key={i}>
                <td className={`${tdl} whitespace-nowrap tabular-nums`}>
                  <Link href={`${go(y, m, x.date)}#${LIST}`} className="text-neutral-400 hover:text-neutral-100">{x.date}</Link>
                </td>
                <td className={tdl}>
                  <CalTitle x={x} q={q} />
                  <CalSub x={x} q={q} />
                </td>
                <td className={tdl}>{x.kind === 'in' ? '입금' : '출금'}</td>
                {/* 상태 칸은 중립색, 예정일 지남만 빨강(261116 감사) */}
                <td className={`${tdl} whitespace-nowrap text-neutral-400`}><span style={x.state === 'late' || x.state === 'arrears' ? { color: ALERT } : undefined}>{stateText(x)}</span><Overdue show={ODD.includes(x.state) && x.date < today} /></td>
                <td className={td}>{won(x.krw)}</td>
              </tr>
            ))}
          </Table>
          </div>
        </>) : (
          <p className="text-sm text-neutral-500">{f ? '찾는 안건이 없습니다.' : k || st ? '고른 구분, 상태에 맞는 입출금이 없습니다.' : day ? '이 날짜에 입출금이 없습니다.' : '이 달에 입출금이 없습니다.'}</p>
        )}
      </section>
      <p className="text-xs text-neutral-500">
        입금은 부가세 포함 입금 예상액, 출금은 실지급액입니다. 날짜를 정하는 규칙은 <Link href={q({ tab: 'basis' })} className="text-neutral-400 underline hover:text-neutral-200">기준 탭</Link>에 있습니다.
      </p>
      </>}
    </div>
  )
}

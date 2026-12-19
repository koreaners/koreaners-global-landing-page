// 집계 점검: node lib/finance/model.check.mjs
// 라이브 대조(노션 실제 조회, 집계만 출력): NODE_OPTIONS=--dns-result-order=ipv4first node lib/finance/model.check.mjs --live
//   env: NOTION_TOKEN, NOTION_CONTRACT_DS_ID=4eb8ad43-1870-40b7-af18-5c3a8e71a3e1(Contract DB), NOTION_PAYOUT_DS_ID=856f8275-6986-4e95-ac95-347227925bed(지급내역 DB)
import assert from 'node:assert/strict'
import { bandOf, bandSim, simDefaults, dealLine, minSupply, cashAnchor, cashOutlook, expenseItems, expensePayday, fixedBase, fixedCheck, fixedItems, fixedTable, payDay, recurItems, recurOpenItems, arrearsItems, arrearsRows, ledgerCat, ledgerEnd, ROTATE, payGroups, rotateOf, agingBuckets, confirmedMargin, atMix, bandGaps, buildModel, isFee, resourceBands, reverseCap, needsLink, calBlocked, calendarMonth, dailyBalance, flightLate, grossPayoutKrw, netPayoutKrw, ownerAlias, ownerConfirmed, ownersOf, cnt, defaultQuarter, quarterOf, quarterLabel, quarters, quarterSheet, quarterTitle, parseAmount, payoutDue, payoutKrw, priorPeriod, inPeriod, recognitions } from './model.ts'
import { sheetContracts } from './sheet.ts'
import { sortRows } from '../../app/admin/finance/sort-rows.ts'
import { igHandle, sentences } from '../../app/admin/finance/text.ts'
import { freshRows } from '../../app/admin/finance/fresh-rows.ts'
import { monthSeats } from '../../app/admin/finance/month-seats.ts'
// 월별 석(item 181): 칸을 달로 묶어 평균, 곧 시작은 deal_list 날짜로 가름(가짜 값)
{
  const d = (soon, heads, share, start, end) => ({ soon, heads, share, start, end })
  const A = { roles: ['운영'], load: { heads: 3, deal_list: [d(false, 3, 1, '2026-12-01', ''), d(true, 4, 0.5, '2027-01-05', '2027-01-20'), d(true, 1, 1, '', ''), d(true, 2, 1, '2026-12-20', '')] }, ahead: { soon_heads: 5, at: [6, 6, 8, 6] } } // 마지막: 시작일이 기준일(덮어쓴 값)이라 이미 시작
  const B = { roles: [], load: { heads: 2, deal_list: [d(false, 2, 1, '2026-12-01', '2026-12-28')] }, ahead: { soon_heads: 0, at: [2, 0, 0, 0] } }
  const m = monthSeats([A, B, { roles: ['운영'] }], '2026-12-20', ['2026-12-27', '2027-01-03', '2027-01-10', '2027-01-24'], '2026-12-20', (r) => r.roles.includes('운영'))
  assert.deepEqual(m, [
    { month: '2026-12', days: ['2026-12-20', '2026-12-27'], ops: { run: 5, soon: 2, stage: 2 }, rest: 2 }, // 지금 [5, 3] + 12/27 [5, 1](시작일 없는 곧 시작만) 평균, 이미 시작한 2는 운영 중 안 섭외 단계
    { month: '2027-01', days: ['2027-01-03', '2027-01-10', '2027-01-24'], ops: { run: 5, soon: 5 / 3, stage: 2 }, rest: 0 }, // 1/10 만 4 × 0.5 가 걸림
  ])
  assert.equal(monthSeats([{ load: { heads: 1 }, ahead: { soon_heads: 0, at: [1] } }], '2026-12-20', ['2026-12-27'], '2026-12-20', () => true), null) // deal_list 없는 옛 파일
}
// 안건별 하한, 견적 역산(가짜 상수: 실제 값은 추이 파일 band_lines.deal 에만)
{
  const K = { other: 0.2, share: 0.02, share_goal: 0.01, floor_add: 0.04, goal_add: 0.08, seat: 100_000, sales: 200_000, mgmt: 100_000, w: [1, 2, 2.5, 4], rot: [1, 1, 1.5, 2], small: [30, 40], unit: 500_000 }
  assert.deepEqual(dealLine(K, 40_000_000, 60, 2), { band: 3, be: 53, floor: 58, goal: 62, months: 2, avg: false }) // 20% + (1,200만 + 80만 + 10만) ÷ 4천만 = 52.25%, 하한 + 4 + 2 = 58.25 내림, 목표 + 8 + 1 올림
  assert.deepEqual(dealLine(K, 3_000_000, 1), { band: 1, be: 40, floor: 46, goal: 49, months: 1, avg: true }) // 기간 없으면 구간 평균
  assert.deepEqual(dealLine(K, 2_999_999, 9), { band: 0, be: null, floor: 30, goal: 40, months: null, avg: false }) // 300만 미만은 small 그대로
  const D = (k, people, line) => (s) => dealLine(k, s, people)[line]
  const L = [30, 40, 35, 35] // 가짜 구간 하한(결재선, 실제 값은 추이 파일)
  assert.equal(minSupply((s) => L[bandOf(s)], 2_500_000, 1, K.unit), 4_167_000) // 300만 미만 30%론 357만이라 구간 밖, 다음 구간 40%: 250만 ÷ 0.6
  assert.equal(minSupply((s) => L[bandOf(s)], 100_000, 6, K.unit), 3_000_000) // 6명 × 1인 기준이 300만 미만에서 안 맞으면 다음 구간
  assert.equal(minSupply(D(K, 1, 'floor'), 1_200_000, 1, K.unit), 1_715_000) // 300만 미만 30%: 120만 ÷ 0.7
  assert.equal(minSupply(D(K, 1, 'goal'), 1_200_000, 1, K.unit), 2_000_000)
  assert.equal(minSupply(D(K, 1, 'floor'), 2_500_000, 1, K.unit), 4_167_000) // 300만 미만으론 못 내고 다음 구간, 하한 40%(내림): 250만 ÷ 0.6
  assert.equal(minSupply(D(K, 1, 'floor'), 20_000_000, 1, K.unit), 27_778_000)
  assert.equal(minSupply(D(K, 5, 'floor'), 100_000, 5, K.unit), 2_500_000) // 300만 미만은 인원 × 1인 기준 아래로 못 내림
  assert.equal(minSupply(D(K, 6, 'floor'), 100_000, 6, K.unit), 3_000_000) // 6명이면 300만 미만에선 못 내고 다음 구간(하한 62%)
  assert.equal(minSupply(D({ ...K, other: 0.95, small: [100, 100] }, 1, 'floor'), 3_000_000, 1, K.unit), null) // 선이 늘 100% 이상이면 못 냄
}
// 마진 시뮬레이터(item 121): brain band_lines 를 가짜 상수로 돌린 출력과 같아야 함(실제 입력은 추이 파일 band_lines.inputs 에만)
{
  const I = { seat_ok: 20, mix: [0.4, 0.3, 0.2, 0.1], rot: [1, 1.2, 1.5, 2], hpd: [1, 3, 4, 8], price: [1_000_000, 5_000_000, 15_000_000, 40_000_000], w: [1, 1.5, 2, 3],
    ops_pay: 2_000_000, sales_fix: 10_000_000, mgmt_fix: 3_000_000, other_fix: 60_000_000, small: [30, 40], add: [0.05, 0.1],
    split: [{ label: '1인', share: 0.8, heads: 1, price: 900_000 }, { label: '다인', share: 0.2, heads: 3, price: 1_500_000 }] }
  const pick = (r) => ({ be: r.be, floor: r.floor, goal: r.goal, be_all: r.beAll, small: r.small.map((x) => x.be), fixed: Math.round(r.fixed), sales: Math.round(r.sales) })
  const D = simDefaults(I, 5)
  const r5 = bandSim(I, D)
  assert.deepEqual(pick(r5), { be: [80, 47, 38, 36], floor: [30, 54, 44, 42], goal: [40, 60, 50, 48], be_all: 39.9, small: [85, 76], fixed: 83_000_000, sales: 207_943_925 }) // brain band_lines(5)
  assert.deepEqual([r5.wGoal, r5.op], [50.3, 21_590_000]) // brain goal_of(5) 공헌이익률, 영업이익
  // 10명, 영업 2배, 경영지원 1.5배 = brain 에서 SALES_FIX, MGMT_FIX 를 바꾸고 band_lines(10)
  assert.deepEqual(pick(bandSim(I, { ...D, n: 10, salesFixX: 2, mgmtFixX: 1.5 })), { be: [62, 32, 23, 21], floor: [30, 38, 29, 27], goal: [40, 44, 35, 33], be_all: 25.1, small: [67, 60], fixed: 104_500_000, sales: 415_887_850 })
  // 매출 배수 = 건당 공급가 배수, 적정 석을 바꿔도 운영 인건비 총액은 그대로
  assert.deepEqual(pick(bandSim(I, { ...D, salesX: 2 })), pick(bandSim({ ...I, price: I.price.map((p) => p * 2), split: I.split.map((x) => ({ ...x, price: x.price * 2 })) }, D)))
  assert.equal(Math.round(bandSim(I, { ...D, seatOk: 30 }).fixed), 83_000_000)
  // 300만 미만 비중 0: 그 구간 손익분기 null, 나머지는 계산
  const z = bandSim(I, { ...D, mix: [0, 0.5, 0.3, 0.2] })
  assert.equal(z.be[0], null); assert.ok(z.floor.slice(1).every((x) => Number.isInteger(x)))
}
assert.deepEqual(sentences('가(나. 다) 라. 마'), ['가(나. 다) 라.', '마'])
assert.deepEqual(sentences('가. 나.'), ['가.', '나.'])
assert.equal(igHandle('https://www.instagram.com/abc_1/?hl=ko'), 'abc_1')

const R = { JPY: 10, USD: 1000, CNY: 200, at: 't', source: 't' }
const base = { brand: '', corp: '', owner: '', isExpense: false, supplyJpy: null, preText: '', postText: '', preDate: null, postDate: null, preDue: null, postDue: null, contractDate: null, startDate: null, link: null }

assert.equal(parseAmount('₩ 2,970,000 (10% VAT 포함)'), 2970000)
assert.equal(parseAmount('판매수수료 15% (VAT포함, 집계 후 확정)'), null)
assert.deepEqual(recognitions({ ...base, method: '선금+잔금', preText: '1,000,000', postText: '3,000,000', preDate: '2026-01-05' }).map((x) => x.share), [0.25, 0.75])
assert.equal(recognitions({ ...base, method: '선금+잔금', preText: '50%', postText: '' })[0].estimated, true)

const contracts = [
  { ...base, id: 'a', code: '2601-S-A-001', owner: '담당A', method: '선금+잔금', supplyKrw: 1000, preText: '500', postText: '500', preDate: '2026-01-10', contractDate: '2026-01-01' },
  { ...base, id: 'b', code: '2602-S-B-001', method: '잔금 100%', supplyKrw: null, supplyJpy: 100, postDate: null, contractDate: '2026-02-01' },
  { ...base, id: 'p', code: 'P-2602-001', isExpense: true, method: null, supplyKrw: 999, contractDate: '2026-02-01' },
]
// 선금+잔금은 금액 글이 1,000 미만이라 반반 어림
const pay = (o) => ({ pid: 1, status: '송금 완료', currency: 'KRW', amount: 0, krwBilled: null, sentDate: null, reqDate: null, contractId: null, blocked: [], ...o })
const payouts = [
  pay({ id: '1', name: 'X', amount: 300, contractId: 'a', sentDate: '2026-02-03' }),
  pay({ id: '2', name: 'Y', amount: 100, contractId: 'a', status: '보류' }),
  pay({ id: '3', name: 'Y', currency: 'JPY', amount: 50, contractId: 'b', status: '모인 접수' }),
  pay({ id: '4', name: 'Z', amount: 70, sentDate: '2026-03-01' }),
]
const m = buildModel(contracts, payouts, R, { year: 2026, month: null })
assert.equal(m.summary.revenue, 500) // a 선금 몫만 입금
// 매출 통화별 나눔: 통화 칸이 USD면 공급가(원) 그대로 달러 몫으로, 통화 칸이 없으면 공급가 칸으로 판정
const mcur = buildModel([...contracts, { ...base, id: 'u', code: '2603-S-U-001', method: '잔금 100%', supplyKrw: 2000, currency: 'USD', postDate: '2026-03-02' }], [], R, { year: 2026, month: null })
assert.deepEqual(mcur.summary.revenueByCur, { KRW: 500, USD: 2000 })
assert.deepEqual(mcur.monthly.find((x) => x.month === '2026-03').revenueByCur, { USD: 2000 })
assert.equal(m.summary.receivable, 500 + 1000) // a 잔금 + b(엔화 100 × 10)
assert.equal(m.summary.settled, 300 + 70)
assert.equal(m.summary.settledEst, 0)
// 송금일 없는 송금 완료: 송금 요청일(신청일)이 있으면 그 달로 어림, 날짜가 하나도 없으면 빠짐
const me = buildModel(contracts, [...payouts, pay({ id: '7', name: 'W', amount: 40, reqDate: '2026-04-02' }), pay({ id: '8', name: 'V', amount: 9 })], R, { year: 2026, month: 4 })
assert.deepEqual([me.summary.settled, me.summary.settledEst, me.gaps.doneByReq.count, me.gaps.doneNoDate.count], [40, 40, 1, 1])
assert.equal(m.summary.payable, 500) // 보류 100은 held로만
assert.equal(m.summary.held, 100)
assert.equal(m.summary.held, 100)
assert.equal(m.contracts.length, 2) // 지출 계약 제외
assert.equal(m.summary.margin, (1000 - 300 - 100) + (1000 - 500)) // a의 보류 100도 원가(Leo 261102)
assert.deepEqual([m.summary.marginSupply, m.summary.marginN], [2000, 2]) // 마진 모수: 지급이 연결된 계약의 공급가와 건수
// 지급이 하나도 연결되지 않은 계약은 마진, 마진율에서 빠짐(공급가 전액이 마진이 되지 않게)
const mn = buildModel([...contracts, { ...base, id: 'n', code: '2601-S-N-001', method: '잔금 100%', supplyKrw: 5000, contractDate: '2026-01-03' }], payouts, R, { year: 2026, month: null })
assert.deepEqual([mn.summary.margin, mn.summary.marginRate, mn.contracts.find((x) => x.c.id === 'n').margin], [m.summary.margin, m.summary.marginRate, null])
// 원가 확정 마진(개요 타일, 인혁 261204): 지급 덜 붙은 달의 계약과 지급 연결 없는 계약은 뺌, 고른 기간에 없는 thin 달은 표시 안 함
assert.deepEqual(confirmedMargin(m.contracts, (x) => x === '2026-03'), { margin: m.summary.margin, rate: m.summary.marginRate, supply: 2000, n: 2, out: 0, thin: [] })
assert.deepEqual(confirmedMargin(mn.contracts, (x) => x === '2026-01'), { margin: 500, rate: 0.5, supply: 1000, n: 1, out: 1, thin: ['2026-01'] })
// 담당자별 원가 확정 마진: confirmedMargin과 같은 계약만, 공동 담당은 n분의 1, 담당자 합 = 회사 합
assert.deepEqual([...ownerConfirmed(mn.contracts, mn.alias, mn.dealOwner, (x) => x === '2026-01')], [['미배정', { margin: 500, supply: 1000, rate: 0.5 }]])
const oc = ownerConfirmed(m.contracts.map((x) => (x.c.id === 'a' ? { ...x, c: { ...x.c, owner: '담당A/담당B' } } : x)), {}, {}, () => false)
assert.deepEqual(oc.get('담당B'), { margin: 300, supply: 500, rate: 0.6 })
const all2 = [...ownerConfirmed(mn.contracts, mn.alias, mn.dealOwner, () => false).values()]
const cm2 = confirmedMargin(mn.contracts, () => false)
assert.deepEqual([all2.reduce((a, o) => a + o.margin, 0), all2.reduce((a, o) => a + o.supply, 0)], [cm2.margin, cm2.supply])
// 계약 입금액(안건 탭 입금, 담당자 입금액)도 개요 현금 매출처럼 은행 원장 공급가 일부 입금을 셈
assert.equal(buildModel([{ ...base, id: 'k', code: '2601-S-K-001', method: '잔금 100%', supplyKrw: 1000, contractDate: '2026-01-05' }], [], R, { year: 2026, month: null }, '2026-02-01', 'cash', [{ db: 'contract', page: 'k', part: '', kind: '공급가', amount: 300, at: '2026-01-20' }]).contracts[0].received, 300)
// 정렬 키는 주소 값: get에 없는 키(프로토타입 이름 포함), 배열, 빈 값은 정렬하지 않고 그대로
const sr = [{ v: 2 }, { v: 1 }, { v: null }], by = { v: (x) => x.v }
assert.deepEqual(sortRows(sr, 'v', by), [{ v: 1 }, { v: 2 }, { v: null }])
assert.deepEqual(sortRows(sr, '-v', by), [{ v: 2 }, { v: 1 }, { v: null }])
for (const s of ['__proto__', 'valueOf', '-hasOwnProperty', ['v', 'v'], undefined]) assert.equal(sortRows(sr, s, by), sr)
// 마진 카드 「매출의 X%만 지급 연결」: 분자도 매출과 같은 기준(현금은 입금된 몫, 발생은 계약일)이라 100%를 넘지 않음
const nIn = { ...base, id: 'n', code: '2601-S-N-001', method: '잔금 100%', supplyKrw: 5000, contractDate: '2026-01-03', postDate: '2026-01-20' }
const ml = buildModel([...contracts, nIn], payouts, R, { year: 2026, month: null })
assert.deepEqual([ml.summary.revenue, ml.summary.linkedRevenue], [500 + 5000, 500])
const mlc = buildModel([...contracts, nIn], payouts, R, { year: 2026, month: null }, undefined, 'contract')
assert.deepEqual([mlc.summary.revenue, mlc.summary.linkedRevenue], [1000 + 1000 + 5000, 1000 + 1000])
// 보류 지급만 연결된 계약도 보류를 원가로 마진을 셈
assert.equal(buildModel([{ ...base, id: 'h', code: '2601-S-H-001', method: '잔금 100%', supplyKrw: 800, contractDate: '2026-01-04' }], [pay({ id: '9', name: 'Q', amount: 50, contractId: 'h', status: '보류' })], R, { year: 2026, month: null }).contracts[0].margin, 750)
const x = m.creators.find((c) => c.name === 'X')
assert.equal(x.revenue, 375) // a 공급가 1000 × 300/400 = 750 가운데 입금된 선금 몫 절반만(현금 기준, Leo 261111), 보류인 Y도 몫을 받음(Leo 261102)
assert.equal(x.estimated, 375) // a는 X, Y 두 명이라 지급 비율 배분은 추정
assert.equal(buildModel(contracts, payouts, R, { year: 2026, month: null }, undefined, 'contract').creators.find((c) => c.name === 'X').revenue, 750) // 발생 기준은 몫 전부
// 매출 단가: 단가 있는 지급은 그 값(엔화 계약은 공급가 환산 비율), 남은 공급가는 단가 없는 지급끼리 지급액 비율로 나누고 추정 표시
const kc = [
  { ...base, id: 'k', code: '2603-V-K-001', method: '잔금 100%', supplyKrw: 1000, contractDate: '2026-03-01', postDate: '2026-03-20' },
  { ...base, id: 'j', code: '2603-V-J-001', method: '잔금 100%', supplyKrw: null, supplyJpy: 100, contractDate: '2026-03-01', postDate: '2026-03-20' },
]
const mk = buildModel(kc, [
  pay({ id: 'k1', name: 'A', amount: 200, contractId: 'k', price: 600 }),
  pay({ id: 'k2', name: 'B', amount: 100, contractId: 'k' }),
  pay({ id: 'k3', name: 'C', amount: 100, contractId: 'k' }),
  pay({ id: 'j1', name: 'D', amount: 10, contractId: 'j', price: 30 }),
  pay({ id: 'j2', name: 'E', amount: 10, contractId: 'j' }),
], R, { year: 2026, month: null })
const cr = (n) => mk.creators.find((c) => c.name === n)
assert.deepEqual(['A', 'B', 'C', 'D', 'E'].map((n) => [cr(n).revenue, cr(n).estimated]), [[600, 0], [200, 200], [200, 200], [300, 0], [700, 700]])
assert.equal(mk.contracts.find((c) => c.c.id === 'k').margin, 1000 - 400) // 계약 마진은 그대로
// 한 사람만 든 계약은 지급 비율 배분이어도 추정이 아님(b는 Y 혼자)
assert.equal(buildModel(contracts, payouts, R, { year: 2026, month: null }, undefined, 'contract').creators.find((c) => c.name === 'Y').shares.find((s) => s.c.id === 'b').estimated, false) // b는 입금 전이라 발생 기준으로 봄
// 여러 명이 든 계약에 보류가 섞여도 크리에이터 마진 합 = 계약 마진(보류도 몫을 받고 원가에 듦, Leo 261102)
{
  const cs = [{ ...base, id: 'h2', code: '2604-S-H-002', method: '잔금 100%', supplyKrw: 1000, contractDate: '2026-04-01', postDate: '2026-04-20' }]
  const mh = buildModel(cs, [
    pay({ id: 'h1', name: 'A', amount: 200, contractId: 'h2' }),
    pay({ id: 'h2', name: 'B', amount: 100, contractId: 'h2' }),
    pay({ id: 'h3', name: 'C', amount: 300, contractId: 'h2', status: '보류' }),
    pay({ id: 'h4', name: 'D', amount: 400, contractId: 'h2', status: '보류', note: '261028 Leo: 중복 행, 보류 해제 금지. 같은 건은 #h1' }),
  ], R, { year: 2026, month: null })
  const cm = mh.creators.reduce((a, c) => a + c.shares.reduce((b, s) => b + s.share - s.paid, 0), 0)
  assert.equal(mh.contracts[0].margin, 1000 - 600)
  assert.equal(Math.round(cm), mh.contracts[0].margin)
  assert.equal(mh.creators.find((c) => c.name === 'C').revenue, 500) // 1000 × 300/600
  assert.equal(mh.creators.find((c) => c.name === 'D').revenue, 0) // 해제 금지 보류는 몫도 원가도 없음
  assert.deepEqual(mh.gaps.dead, { count: 1, krw: 400 })
  // 맨 윗줄만 봄: 옛 줄의 해제 금지(#983), 「확인 전」 조건부 해제 금지(#955)는 나갈 돈이라 원가
  const keep = [
    pay({ id: 'k1', name: 'E', amount: 100, contractId: 'h2', status: '보류', note: '261029 Leo: 11/30 정기 송금, 이 행으로 지급\n261028 Leo: 중복 행으로 닫음, 보류 해제 금지' }),
    pay({ id: 'k2', name: 'F', amount: 100, contractId: 'h2', status: '보류', note: '261029 Leo: 언제 나갔는지 확인 전 보류 해제 금지' }),
  ]
  assert.equal(buildModel(cs, keep, R, { year: 2026, month: null }).contracts[0].margin, 1000 - 200)
  assert.equal(mh.creators.find((c) => c.name === 'C').held, 300) // 정산 쪽 상태별 합은 그대로
  // 종결 행은 정산 합계, 건수, 보류에서도 빠짐(261112)
  const mz = buildModel(cs, [pay({ id: 'z1', name: 'C', amount: 300, contractId: 'h2', status: '보류' }), pay({ id: 'z2', name: 'C', amount: 300, contractId: 'h2', status: '종결' })], R, { year: 2026, month: null })
  assert.deepEqual(['paid', 'paidCount', 'held'].map((k) => mz.creators.find((c) => c.name === 'C')[k]), [300, 1, 300])
}
// 매출 단가 합이 공급가를 넘으면 단가 비율로 줄여 몫 합 = 공급가, 점검에 1건
{
  const cs = [{ ...base, id: 'o', code: '2604-S-O-001', method: '잔금 100%', supplyKrw: 1000, contractDate: '2026-04-01', postDate: '2026-04-20' }]
  const mo = buildModel(cs, [
    pay({ id: 'o1', name: 'A', amount: 100, contractId: 'o', price: 900 }),
    pay({ id: 'o2', name: 'B', amount: 100, contractId: 'o', price: 600 }),
    pay({ id: 'o3', name: 'C', amount: 100, contractId: 'o' }),
  ], R, { year: 2026, month: null })
  assert.deepEqual(['A', 'B', 'C'].map((n) => mo.creators.find((c) => c.name === n).revenue), [600, 400, 0])
  assert.equal(mo.gaps.overPriced, 1)
  assert.equal(m.gaps.overPriced, 0)
  assert.deepEqual(mo.gaps.highMargin, { missing: 1, pending: 0 }) // 공급가 1000에 지급 300, 마진율 70%, 4/20 입금분 송금 회차(5월 말) 지남
  assert.deepEqual(m.gaps.highMargin, { missing: 0, pending: 0 })
}
// 원가 덜 붙음(인혁 261112): 계약 단위, 입금과 송금 회차가 끝났으면 missing, 아니면 pending. 체험단(T) 문턱 0.85, 예상 원가(원)가 있으면 그 90%와 대조
{
  const T = '2026-11-12'
  const k = (id, code, o) => ({ ...base, id, code, method: '잔금 100%', supplyKrw: 1000, contractDate: '2026-04-01', postDate: '2026-04-20', ...o })
  const cs = [
    k('m1', '2604-S-M-001'), // 마진 80%, 입금, 송금 회차 지남 → missing
    k('m2', '2604-S-M-002', { postDate: null }), // 마진 80%, 입금 전 → pending
    k('m3', '2610-S-M-003', { postDate: '2026-10-30' }), // 10/30 입금은 11월 말 회차 → pending
    k('m4', '2604-T-M-004'), // 체험단 마진 80% < 0.85 → 없음
    k('m5', '2604-T-M-005'), // 체험단 마진 90% → missing
    k('m6', '2604-S-M-006', { expectedCost: 220 }), // 마진 80%지만 지급 200이 예상 원가 220의 90%(198) 이상 → 없음
    k('m7', '2604-S-M-007', { expectedCost: 600 }), // 마진 50%여도 지급 500 < 540 → missing
  ]
  // M0은 m1, m3 두 계약에 지급(현금 기준이라 입금 전 m2는 매출 몫 없음)
  const ps = [['m1', 200], ['m2', 200], ['m3', 200], ['m4', 200], ['m5', 100], ['m6', 200], ['m7', 500]].map(([c, a], i) => pay({ id: `mp${i}`, name: i === 0 || i === 2 ? 'M0' : `M${i}`, amount: a, contractId: c, sentDate: '2026-05-29' }))
  const mm = buildModel(cs, ps, R, { year: 2026, month: null }, T)
  assert.deepEqual(cs.map((c) => mm.contracts.find((x) => x.c.id === c.id).costFlag), ['missing', 'pending', 'pending', null, 'missing', null, 'missing'])
  assert.deepEqual(mm.gaps.highMargin, { missing: 3, pending: 2 })
  // 크리에이터 몫에도 계약 표시가 붙음: M0은 m1(missing)과 m3(pending) 두 계약
  assert.deepEqual(mm.creators.find((c) => c.name === 'M0').shares.map((s) => s.flag).sort(), ['missing', 'pending'])
}
// 「크리에이터 지급 없음」: 지급 없이도 원가 0으로 마진에 들고 원가 덜 붙음 표시가 없음, 체크 없는 지급 0건 계약은 그대로 마진 밖(261120)
{
  const T = '2026-11-12'
  const k = (id, code, o) => ({ ...base, id, code, method: '잔금 100%', supplyKrw: 1000, contractDate: '2026-04-01', postDate: '2026-04-20', ...o })
  const cs = [k('n1', '2604-M-N-001', { noPayout: true }), k('n2', '2604-S-N-002')]
  const mn = buildModel(cs, [], R, { year: 2026, month: null }, T)
  const row = (id) => mn.contracts.find((x) => x.c.id === id)
  assert.equal(row('n1').margin, 1000)
  assert.equal(row('n1').costFlag, null)
  assert.equal(row('n2').margin, null)
  assert.equal(mn.summary.marginN, 1)
}
const y = m.creators.find((c) => c.name === 'Y')
// 크리에이터 월별: 현금은 매출 몫을 입금 회차의 달, 정산은 송금 완료만 송금일 달. Y는 a 선금(1/10 입금) 몫 250 × 0.5만, 보류, 접수 지급은 정산에서 빠짐
// 안건 수는 현금에서도 계약 기준일의 달: Y의 b(2월 계약, 입금 전)는 돈 0인 2월 안건 1건, X의 a(1월 계약)는 송금이 2월이어도 1월에만 셈
assert.deepEqual(y.months.map((o) => [o.month, o.keys.length, o.revenue, o.paid]), [['2026-02', 1, 0, 0], ['2026-01', 1, 125, 0]])
assert.deepEqual(x.months.map((o) => [o.month, o.keys.length, o.revenue, o.paid]), [['2026-02', 0, 0, 300], ['2026-01', 1, 375, 0]])
// 발생은 계약 기준일의 달, 최근 달 먼저, 합계는 상세 화면 총계와 같음
const mcb = buildModel(contracts, payouts, R, { year: 2026, month: null }, undefined, 'contract')
assert.deepEqual(mcb.creators.find((c) => c.name === 'Y').months.map((o) => [o.month, o.keys.length]), [['2026-02', 1], ['2026-01', 1]])
for (const c of mcb.creators.filter((c) => c.name !== 'Z')) assert.deepEqual([c.months.reduce((a, o) => a + o.revenue, 0), c.months.reduce((a, o) => a + o.paid, 0)], [c.revenue, c.paid])
assert.equal(y.revenue, 125) // a 몫 250 가운데 입금된 선금 절반만, b(입금 전) 몫 1000은 빠짐
// 현금 기준: 매출 몫 합 = 개요 매출(입금된 계약이 모두 지급 연결일 때), 월별 합 = 총계
assert.equal(m.creators.reduce((a, c) => a + c.revenue, 0), m.summary.revenue)
for (const c of m.creators) assert.equal(c.months.reduce((a, o) => a + o.revenue, 0), c.revenue)
// 크리에이터 상세 표: 지급 행 합계 = 카드(매출 몫, 원가, 정산 합계), 입금 전 계약 행은 몫 대신 「입금 전」
for (const mx of [m, mcb]) for (const c of mx.creators) {
  const s = (f) => c.lines.reduce((a, l) => a + f(l), 0)
  assert.deepEqual([s((l) => l.share), s((l) => l.cost), s((l) => (l.inP ? l.krw : 0))], [c.revenue, c.linkedPaid, c.paid])
}
assert.deepEqual(y.lines.filter((l) => l.c?.id === 'b').map((l) => [l.share, l.why]), [[0, '입금 전']])
// 현금 기준 기간은 지급일이 아니라 입금일: 2025년 지급이라도 2026년 입금이면 2026년 몫, 2025년 입금은 2026년 지급이어도 빠짐. 정산은 지급일 그대로
{
  const cs = [
    { ...base, id: 'e1', code: '2512-S-E-001', method: '잔금 100%', supplyKrw: 1000, contractDate: '2025-12-01', postDate: '2026-01-15' },
    { ...base, id: 'e2', code: '2511-S-E-002', method: '잔금 100%', supplyKrw: 800, contractDate: '2025-11-01', postDate: '2025-12-15' },
    { ...base, id: 'e3', code: '2601-S-E-003', method: '잔금 100%', supplyKrw: 600, contractDate: '2026-01-01', postDate: '2026-01-20', excluded: true },
  ]
  const ps = [
    pay({ id: 'e1p', name: 'P', amount: 400, contractId: 'e1', sentDate: '2025-12-20' }),
    pay({ id: 'e2p', name: 'P', amount: 300, contractId: 'e2', sentDate: '2026-01-05' }),
    pay({ id: 'e3p', name: 'Q', amount: 200, contractId: 'e3', sentDate: '2026-01-25' }),
  ]
  const me2 = buildModel(cs, ps, R, { year: 2026, month: null })
  const pr = me2.creators.find((c) => c.name === 'P')
  assert.deepEqual([pr.revenue, pr.revenueCount, pr.linkedPaid, pr.paid, pr.paidCount], [1000, 1, 400, 300, 1])
  assert.equal(me2.creators.find((c) => c.name === 'Q').revenue, 0) // 매출 제외 계약은 몫 없음(정산은 남음)
  assert.equal(me2.creators.reduce((a, c) => a + c.revenue, 0), me2.summary.revenue)
  // 발생 기준은 계약 기준일로: e1, e2(2025년 계약)는 2026년 지급이어도 빠지고, 2025년에 미리 보낸 e4(2026년 계약, 입금 전)는 들어감. 정산은 지급일 그대로
  const cs4 = [...cs, { ...base, id: 'e4', code: '2602-S-E-004', method: '잔금 100%', supplyKrw: 500, contractDate: '2026-02-01' }]
  const mc2 = buildModel(cs4, [...ps, pay({ id: 'e4p', name: 'P', amount: 100, contractId: 'e4', sentDate: '2025-12-28' })], R, { year: 2026, month: null }, undefined, 'contract')
  const pc = mc2.creators.find((c) => c.name === 'P')
  assert.deepEqual([pc.revenue, pc.revenueCount, pc.linkedPaid, pc.paid], [500, 1, 100, 300])
  assert.equal(mc2.creators.reduce((a, c) => a + c.revenue, 0), mc2.summary.revenue)
  assert.deepEqual([pc.months.reduce((a, o) => a + o.revenue, 0), pc.months.reduce((a, o) => a + o.paid, 0)], [pc.revenue, pc.paid])
}
assert.equal(y.held, 100)
assert.equal(y.inFlight, 500)
assert.equal(m.gaps.unlinked.count, 1)
assert.equal(buildModel(contracts, [...payouts, pay({ notContract: true })], R, { year: 2026, month: null }).gaps.unlinked.count, 1) // 계약 아님 표시 행은 빼고 셈
{ // 송금 완료 미연결 행은 unlinked에는 들고 unlinkedOpen(개요 카드)에는 안 듦
  const g = buildModel(contracts, [pay({ id: 'u1', amount: 70 }), pay({ id: 'u2', amount: 30, status: '대기' })], R, { year: 2026, month: null }).gaps
  assert.deepEqual([g.unlinked, g.unlinkedOpen], [{ count: 2, krw: 100 }, { count: 1, krw: 30 }])
}
assert.equal(m.gaps.estimatedSplit, 1)
assert.deepEqual(m.monthly.map((r) => r.month), ['2026-01', '2026-02', '2026-03'])
assert.equal(buildModel(contracts, payouts, R, { year: 2026, month: 2 }).summary.settled, 300)
// 여러 명이 맡은 계약: 「,」「/」로 나눠 순서 무관하게 같은 사람, 건수와 돈 모두 정담당 n분의 1(설계 261125 결정 2), 담당자 줄 합 = 회사 합계(건수는 계약 수)
{
  const k = (id, owner, supplyKrw) => ({ ...base, id, code: `2605-S-${id}-001`, owner, method: '잔금 100%', supplyKrw, contractDate: '2026-05-01' })
  const mo = buildModel([k('o1', '리카, 사야카', 1000), k('o2', '사야카/리카', 500), k('o3', ' 리카 ', 300), k('o4', '', 200)], [pay({ id: 'op', name: 'X', amount: 100, contractId: 'o1' })], R, { year: 2026, month: null })
  const ow = Object.fromEntries(mo.owners.map((o) => [o.owner, [o.supply, o.count, o.cost]]))
  assert.deepEqual(ow, { 리카: [1050, 2, 50], 사야카: [750, 1, 50], 미배정: [200, 1, 0] })
  const sumOf = (md) => [md.owners.reduce((a, o) => a + o.count, 0), md.owners.reduce((a, o) => a + o.supply, 0), md.owners.reduce((a, o) => a + o.cost, 0)]
  const total = (md) => { const pr = md.contracts.filter((x) => x.supply != null); return [pr.length, pr.reduce((a, x) => a + x.supply, 0), pr.reduce((a, x) => a + x.cost, 0)] }
  assert.deepEqual(sumOf(mo), total(mo)) // 담당자별 건수 합 = 계약 수, 금액 합 = 전체 금액
  // 주간 잡 안건별 정담당(deal_owner)이 있으면 계약 담당자(정)보다 먼저, 빈 목록은 없는 것으로
  const deal = { '2605-S-o1-001': ['소희'], '2605-S-o4-001': ['유키코', '기범'], '2605-S-o3-001': [] }
  const md = buildModel([k('o1', '리카, 사야카', 1000), k('o2', '사야카/리카', 500), k('o3', ' 리카 ', 300), k('o4', '', 200)], [pay({ id: 'op', name: 'X', amount: 100, contractId: 'o1' })], R, { year: 2026, month: null }, undefined, 'cash', [], {}, deal)
  assert.deepEqual(Object.fromEntries(md.owners.map((o) => [o.owner, [o.supply, o.count, o.cost]])), { 소희: [1000, 1, 100], 리카: [550, 1.5, 0], 사야카: [250, 0.5, 0], 유키코: [100, 0.5, 0], 기범: [100, 0.5, 0] })
  assert.deepEqual(sumOf(md), total(md))
  assert.equal(md.dealOwner, deal)
  assert.deepEqual(ownersOf({ code: 'X-1', owner: '리카' }, {}, { 'X-1': ['소희', '소희'] }), ['소희'])
  assert.deepEqual(ownersOf({ code: 'X-2', owner: '리카' }, {}, { 'X-1': ['소희'] }), ['리카'])
  assert.deepEqual([cnt(1 / 3 + 1 / 3 + 1 / 3), cnt(2.5), cnt(1 / 3), cnt(0), cnt(0.1 + 0.2)], ['1', '2.5', '0.3', '0', '0.3']) // 건수 표기
}
// 담당자 별칭 표(구성원 DB): 짧은 이름, 표기 칸 항목 → 전체 이름, 두 사람에게 겹치는 짧은 이름은 뺌, 표에 없으면 원문 그대로
{
  const t = ownerAlias([
    { name: '홍 길동', aka: [] },
    { name: '김철수', aka: [' Kim Chulsoo ', '철', ''] },
    { name: '박영희', aka: [] },
    { name: '최영희', aka: ['영희씨'] },
    { name: '이몽룡', aka: [''] }, // 표기 속성 없음: source.ts 가 String(null ?? '').split(',') = ['']
  ])
  assert.deepEqual([t['길동'], t['철수'], t['몽룡']], ['홍 길동', '김철수', '이몽룡']) // 띄어 쓴 이름은 끝 토막, 붙여 쓴 이름은 첫 글자 뺀 나머지
  assert.deepEqual([t['Kim Chulsoo'], t['철'], t['영희씨']], ['김철수', '김철수', '최영희']) // 표기 항목(앞뒤 공백 제거), 겹친 사람도 표기는 들어감
  assert.ok(!('영희' in t) && !('' in t)) // 겹치는 짧은 이름, 빈 항목은 없음
  for (const n of ['홍 길동', '김철수', '박영희', '최영희', '이몽룡']) assert.equal(t[n], n) // 대표 표기 = 전체 이름
  assert.deepEqual(ownerAlias([]), {}) // 구성원 DB 실패 → 빈 표
  const c = (owner) => ({ owner })
  assert.deepEqual(ownersOf(c('철수, Kim Chulsoo / 길동'), t), ['김철수', '홍 길동'])
  assert.deepEqual(ownersOf(c('영희, 외부인'), t), ['영희', '외부인'])
  assert.deepEqual(ownersOf(c('철수'), {}), ['철수'])
  assert.deepEqual(ownersOf(c(' '), t), ['미배정'])
  const k = (id, owner, supplyKrw) => ({ ...base, id, code: `2605-S-${id}-001`, owner, method: '잔금 100%', supplyKrw, contractDate: '2026-05-01' })
  const ma = buildModel([k('a1', '철수, 길동', 1000), k('a2', '김철수', 500)], [], R, { year: 2026, month: null }, undefined, 'contract', [], t)
  assert.deepEqual(Object.fromEntries(ma.owners.map((o) => [o.owner, [o.count, o.supply]])), { 김철수: [1.5, 1000], '홍 길동': [0.5, 500] })
  assert.equal(ma.alias, t)
  assert.deepEqual([ma.departed, buildModel([], [], R, { year: 2026, month: null }, undefined, 'contract', [], t, {}, ['홍 길동']).departed], [[], ['홍 길동']]) // 구성원 DB 퇴사 이름(담당자 표 퇴사 표시)이 모델에 실림, 없으면 빈 목록
  // 표기 우선순위는 brain name_alias 와 같게: 짧은 이름 < 전체 이름 < 표기(표기가 다른 사람의 전체 이름과 같으면 표기 쪽)
  assert.equal(ownerAlias([{ name: '소희', aka: [] }, { name: '박소희', aka: ['소희'] }])['소희'], '박소희')
}
// 분기 한 장(추이 파일 people): 사람 3명 + 미배정 + 인계 미지정, 달 6개(06~11: 2분기는 6월만, 4분기는 10~11월만). 스키마는 주간 잡과 같게:
// deal_list, rep_list 금액은 계약 전체 값이고 사람 몫은 × share, 달 값(m.supply 등)은 이미 사람 몫의 합
{
  const mm = (deals, supply, contrib, deal_list = [], o = {}) => ({ deals, supply, contrib, rep_n: 0, rep_amt: 0, twikr_est: 0, deal_list, ...o })
  const d = (code, corp, share, supply, contrib, o = {}) => ({ code, corp, share, supply, contrib, rep: false, twikr: false, ...o })
  const none = { proc: { exc: [], late_creator: [], blocked: [] }, open: { backlog: [], open: [] } }
  const P = {
    months: ['2026-06', '2026-07', '2026-08', '2026-09', '2026-10', '2026-11'],
    rows: [
      { name: '소희', status: '재직', roles: ['운영'], m: {
          '2026-07': mm(1, 1000, 300, [d('C1', '가', 1, 1000, 300)]),
          '2026-10': mm(1.5, 1500, 500, [d('C2', '나', 1, 1000, 400, { rep: true }), d('C3', '다', 0.5, 1000, 200)], { rep_n: 1.5, rep_amt: 1300, rep_list: [{ code: 'R1', corp: '라', share: 1, amt: 1000 }, { code: 'R2', corp: '마', share: 0.5, amt: 600 }] }),
          '2026-11': mm(0.5, 300, 100, [d('C3', '다', 0.5, 600, 200, { twikr: true })], { twikr_est: 50 }),
        },
        proc: {
          exc: [{ code: 'C2', name: '나 캠페인', month: '2026-10', share: 1, kind: '계약 연결' }, { code: 'C1', name: '가 캠페인', month: '2026-07', share: 1, kind: '계약서 링크' },
            { code: 'C9', name: '달 빈 항목', month: '', share: 1, kind: '계약 연결' }, { code: 'C8', name: '12월 항목', month: '2026-12', share: 0.5, kind: '계약 연결' }],
          late_creator: [{ code: 'C3', name: '다 캠페인', month: '2026-11', share: 0.5 }],
          blocked: [{ code: 'B1', name: '막힌 건', month: '2026-11', share: 1 }],
        },
        open: { backlog: [{ code: 'C3', name: '다 캠페인', share: 0.5 }, { code: 'C4', name: '사 캠페인', share: 1 }], open: [{ code: 'C2', name: '나 캠페인', share: 1 }, { code: 'C5', name: '아 캠페인', share: 1 / 3 }] } },
      { name: '기범', status: '재직', roles: ['운영'], m: { '2026-10': mm(0.5, 500, 100, [d('C3', '다', 0.5, 1000, 200)]) }, ...none },
      { name: '혜연', status: '재직', roles: ['영업'], m: { '2026-06': mm(1, 400, 100, [d('H0', '자', 1, 400, 100)]), '2026-09': mm(1.5, 2000, 800, [d('H1', '차', 1, 1200, 500), d('H2', '카', 0.5, 1600, 600)]) }, ...none },
      { name: '미배정', status: '', roles: [], m: { '2026-11': mm(1, 700, 200, [d('X1', '타', 1, 700, 200)]) }, ...none },
      { name: '인계 미지정', status: '', roles: [], m: {}, proc: none.proc, open: { backlog: [{ code: 'Y1', name: '유키코 안건', share: 1 }, { code: 'Y2', name: '유이 안건', share: 0.5 }], open: [] } },
    ],
  }
  const acts = { '2026-09': [{ box: '', team: '운영팀', title: '적체 줄이기', text: '', who: '소희' }], '2026-10': [{ box: '', team: '운영팀', title: '다른 사람', text: '', who: '기범' }], '2026-11': [{ box: '', team: '운영팀', title: '같이', text: 't', who: 'Sohee, 기범' }] }
  assert.deepEqual(quarters(P), ['2026-Q2', '2026-Q3', '2026-Q4'])
  assert.deepEqual([quarterOf('2026-10'), quarterOf('2026-03'), quarterLabel('2026-Q4')], ['2026-Q4', '2026-Q1', '2026 4분기'])
  // 기본 분기 = 석 달이 찬 가장 최근 분기, 덜 찬 분기 이름엔 들어 있는 달
  assert.equal(defaultQuarter(P), '2026-Q3')
  assert.deepEqual(['2026-Q2', '2026-Q3', '2026-Q4'].map((q) => quarterTitle(P, q)), ['2026 2분기(6월)', '2026 3분기', '2026 4분기(11월까지)'])
  const x = quarterSheet(P, '소희', '2026-Q4', acts, { Sohee: '소희' })
  assert.deepEqual([x.months, x.full], [['2026-10', '2026-11'], false])
  assert.deepEqual(x.cur, { deals: 2, supply: 1800, contrib: 600, rep_n: 1.5, rep_amt: 1300, twikr_est: 50 })
  assert.deepEqual([x.prev, x.prevQ, x.prevMonths.length], [null, '2026-Q3', 3]) // 덜 찬 분기는 증감 없음
  assert.deepEqual(x.share, { deals: 0.8, supply: 1800 / 2300, contrib: 600 / 700 }) // 같은 기능(운영) 소희 + 기범 합 대비
  // 기여 표: 사람 몫(값 × share), 같은 코드는 금액만 합치고 여러 달이면 몫 없음. 몫 합 = 카드 값
  assert.deepEqual(x.deals.map((y) => [y.code, y.share, y.supply, y.contrib, y.twikr]), [['C2', 1, 1000, 400, false], ['C3', null, 800, 200, true]])
  // 재계약 이름은 deal_list rep 표시(C2)가 아니라 rep_list, 금액은 amt × share
  assert.deepEqual(x.rep.map((y) => [y.code, y.share, y.amt]), [['R1', 1, 1000], ['R2', 0.5, 300]])
  assert.equal(x.rep.reduce((a, y) => a + y.amt, 0), x.cur.rep_amt)
  assert.equal(quarterSheet(P, '기범', '2026-Q4').rep, null) // rep_list 없는 옛 파일: 이름 없음
  // 절차: 달력상 석 달(people.months 밖 12월 포함)에 month 가 드는 항목만, 건수는 share 합
  assert.deepEqual([x.proc.exc.n, x.proc.exc.items.map((y) => y.code), x.proc.late_creator.n, x.proc.blocked.n], [1.5, ['C2', 'C8'], 0.5, 1])
  assert.deepEqual([quarterSheet(P, '소희', '2026-Q3').proc.exc.n, quarterSheet(P, '소희', '2026-Q3').proc.exc.items.map((y) => y.code)], [1, ['C1']])
  for (const q of ['2026-Q1', '2026-Q2', '2026-Q3', '2026-Q4', '2027-Q1']) assert.ok(!quarterSheet(P, '소희', q).proc.exc.items.some((y) => y.code === 'C9')) // 달 빈 항목은 어느 분기에도 없음
  // 마진 미달(261127): 입금 달이 분기 안인 항목만, 옛 파일(margin 없음)은 0건
  const Pm = { ...P, rows: P.rows.map((r) => (r.name === '소희' ? { ...r, proc: { ...r.proc, margin: [{ code: 'M1', name: '미달', month: '2026-09', share: 0.5 }, { code: 'M2', name: '지난', month: '2026-06', share: 1 }] } } : r)) }
  assert.deepEqual([quarterSheet(Pm, '소희', '2026-Q3').proc.margin.n, quarterSheet(Pm, '소희', '2026-Q3').proc.margin.items.map((y) => y.code), quarterSheet(P, '소희', '2026-Q3').proc.margin.n], [0.5, ['M1'], 0])
  // 흐름: 지금 상태, 건수는 몫 합
  assert.deepEqual([x.open.backlog.n, cnt(x.open.open.n), quarterSheet(P, '인계 미지정', '2026-Q4').open.backlog.n], [1.5, '1.3', 1.5])
  assert.deepEqual(x.actions.map((a) => [a.month, a.title]), [['2026-09', '적체 줄이기'], ['2026-11', '같이']]) // 전 분기와 이 분기, 담당이 이 사람(표기 포함)
  // 손계산 값: 분기 합은 그 분기 달만
  assert.deepEqual(quarterSheet(P, '혜연', '2026-Q3').cur, { deals: 1.5, supply: 2000, contrib: 800, rep_n: 0, rep_amt: 0, twikr_est: 0 })
  assert.deepEqual([quarterSheet(P, '혜연', '2026-Q2').cur.supply, quarterSheet(P, '소희', '2026-Q3').cur.supply, quarterSheet(P, '미배정', '2026-Q4').cur.supply], [400, 1000, 700])
  // 기여 표 몫 합 = 카드 값: 모든 사람, 모든 분기
  for (const r of P.rows) for (const q of quarters(P)) {
    const s = quarterSheet(P, r.name, q)
    assert.deepEqual([s.deals.reduce((a, y) => a + y.supply, 0), s.deals.reduce((a, y) => a + y.contrib, 0)], [s.cur.supply, s.cur.contrib])
  }
  // 전 분기 비교: 두 분기 모두 석 달이 찼을 때만. 3분기의 전 분기(6월만)는 덜 참
  const q3 = quarterSheet(P, '혜연', '2026-Q3')
  assert.deepEqual([q3.full, q3.prev, q3.prevMonths], [true, null, ['2026-06']])
  const P2 = { ...P, months: ['2026-04', '2026-05', ...P.months] }
  assert.deepEqual([defaultQuarter(P2), quarterSheet(P2, '혜연', '2026-Q3').prev.deals, quarterSheet(P2, '혜연', '2026-Q3').prev.supply], ['2026-Q3', 1, 400])
  const u = quarterSheet(P, '미배정', '2026-Q4') // 미배정, 인계 미지정도 고를 수 있음. 기능이 없으면 비중 없음
  assert.deepEqual([u.cur.deals, u.share], [1, null])
  assert.equal(quarterSheet(P, '인계 미지정', '2026-Q4').open.backlog.items[0].code, 'Y1')
  assert.equal(quarterSheet(P, '없는 사람', '2026-Q4'), null)
  // 담당 없는 계약은 표에서 「미배정」 줄이 됨. 사람 단면에도 「미배정」 행이 있어 칩으로는 분기 한 장이 열리지만, page.tsx 담당자 표의 「미배정」 링크는 안건 탭 o=미배정으로 감(261208)
  const mu = buildModel([{ ...base, id: 'n1', code: '2610-S-n1-001', owner: '', method: '잔금 100%', supplyKrw: 700, contractDate: '2026-10-01' }], [], R, { year: 2026, month: null })
  assert.deepEqual(mu.owners.map((o) => o.owner), ['미배정'])
  assert.ok(P.rows.some((r) => r.name === mu.owners[0].owner) && quarterSheet(P, mu.owners[0].owner, '2026-Q4').cur.supply === 700)
}
// 서명 전(유니크코드 없음) 계약과 거기 연결된 지급: 받을 돈, 안건, 마진, 크리에이터 매출 몫에서 빠짐
const u = { ...base, id: 'u', code: '', method: '잔금 100%', supplyKrw: 777, contractDate: '2026-02-01' }
const mu = buildModel([...contracts, u], [...payouts, pay({ id: '5', name: 'Y', amount: 10, contractId: 'u', status: '대기' })], R, { year: 2026, month: null })
assert.equal(mu.summary.receivable, m.summary.receivable)
assert.equal(mu.summary.margin, m.summary.margin)
assert.equal(mu.contracts.length, 2)
assert.equal(mu.creators.find((c) => c.name === 'Y').revenue, y.revenue)
assert.equal(mu.creators.find((c) => c.name === 'Y').paid, y.paid + 10) // 서명 전 계약에 걸린 지급도 그 계약일로 기간을 골라 정산에 듦(261113 감사)
assert.equal(mu.gaps.unsigned, 1)
// 견줄 기간: 월은 전월(1월은 전년 12월), 올해 연간은 전년 같은 달까지, 전체는 없음
assert.deepEqual(priorPeriod({ year: 2026, month: 1 }, '2026-10-10'), { year: 2025, month: 12 })
assert.deepEqual(priorPeriod({ year: 2026, month: null }, '2026-10-10'), { year: 2025, month: null, upto: 10, cut: '2025-10-10' })
assert.equal(priorPeriod({ year: 2025, month: null }, '2026-10-10').upto, null)
assert.equal(priorPeriod({ year: null, month: null }, '2026-10-10'), null)
assert.equal(buildModel(contracts, payouts, R, { year: 2026, month: null, upto: 2 }).summary.settled, 300)
// 올해 연간만 전년 같은 날까지 자름(2/29는 2/28), 지난 연도, 월 보기는 자르지 않음
assert.equal(priorPeriod({ year: 2028, month: null }, '2028-02-29').cut, '2027-02-28')
assert.equal(priorPeriod({ year: 2025, month: null }, '2026-10-10').cut, undefined)
assert.equal(priorPeriod({ year: 2026, month: 11 }, '2026-12-09').cut, undefined)
assert.deepEqual([inPeriod('2025-12-09', { year: 2025, month: null, cut: '2025-12-09' }), inPeriod('2025-12-10', { year: 2025, month: null, cut: '2025-12-09' })], [true, false])
assert.deepEqual(['2026-02-02', '2026-02-03'].map((cut) => buildModel(contracts, payouts, R, { year: 2026, month: null, cut }).summary.settled), [0, 300])
// 받을 돈 만기 구간: 예정일 기준, 없으면 「예정일 없음」
const ag = agingBuckets([{ due: '2026-08-01', krw: 5 }, { due: '2026-10-01', krw: 7 }, { due: '2026-10-20', krw: 11 }, { due: null, krw: 13 }], '2026-10-10')
assert.deepEqual(ag.map((b) => b.krw), [5, 0, 7, 11, 0, 13])
const dueModel = buildModel([{ ...contracts[1], postDue: '2026-03-01' }], [], R, { year: 2026, month: null }, '2026-10-10')
assert.equal(dueModel.receivables.buckets[0].krw, 1000) // b 엔화 100 × 10, 예정일 223일 지남
// 비고 「공급자 트위커」 계약: 받을 돈, 캘린더 들어옴 0(트위커 계좌로 받음). 매출은 그대로, 일반 계약은 그대로
const tw = { ...contracts[1], id: 't', postDue: '2026-03-01', twikr: true }
const mt = buildModel([tw, { ...contracts[1], postDue: '2026-03-01' }], [], R, { year: 2026, month: null }, '2026-10-10')
assert.deepEqual(mt.receivables.open.map((o) => [o.c.id, o.krw]), [['b', 1000]])
assert.equal(mt.summary.receivable, 1000)
assert.equal(calendarMonth([tw], [], R, '2026-03', '2026-10-10').length, 0)
// 미수 탭 안내 목록: 트위커 미입금 회차만 금액이 잡힘(받을 돈은 그대로), 입금 끝난 트위커 계약과 일반 계약은 없음
const mtl = buildModel([tw, { ...tw, id: 't2', postDate: '2026-04-01' }, { ...contracts[1], postDue: '2026-03-01' }], [], R, { year: 2026, month: null }, '2026-10-10')
assert.equal(mtl.summary.receivable, 1000)
assert.deepEqual(mtl.receivables.twikr.map((o) => [o.c.id, o.krw, o.part, o.due]), [['t', 1000, '잔금', '2026-03-01']])
assert.equal(buildModel([{ ...contracts[0], twikr: true }], [], R, { year: 2026, month: null }).summary.revenue, buildModel([contracts[0]], [], R, { year: 2026, month: null }).summary.revenue)
// 줄 돈 상태: 송금 완료 뺀 나머지를 대기, 진행 중, 보류로
assert.deepEqual(m.payables.map((b) => [b.label, b.krw]), [['대기', 0], ['송금 진행 중', 500], ['보류', 100]])
// 계약 기준: 계약일의 달에 공급가 전액, 연결된 지급 전체(상태 무관). 연결 없는 지급은 빠짐. 받을 돈, 줄 돈은 같음
const mc = buildModel(contracts, payouts, R, { year: 2026, month: null }, '2026-10-10', 'contract')
assert.equal(mc.summary.revenue, 1000 + 1000)
assert.equal(mc.summary.settled, 300 + 100 + 500)
assert.equal(mc.summary.receivable, m.summary.receivable)
assert.equal(mc.summary.payable, m.summary.payable)
assert.deepEqual(mc.monthly.map((r) => [r.month, r.revenue, r.settled]), [['2026-01', 1000, 400], ['2026-02', 1000, 500]])
// 발생 기준 정산도 마진 원가와 같은 기준: 종결, 해제 금지 보류, 매출 제외 계약의 지급은 뺌(261113 감사)
assert.equal(buildModel([...contracts, { ...contracts[0], id: 'ex', code: '2601-S-EX-001', excluded: true }], [...payouts, pay({ id: 'd1', name: 'X', amount: 999, contractId: 'a', status: '종결' }), pay({ id: 'd2', name: 'X', amount: 888, contractId: 'a', status: '보류', note: '중복 행, 보류 해제 금지' }), pay({ id: 'd3', name: 'X', amount: 777, contractId: 'ex' })], R, { year: 2026, month: null }, '2026-10-10', 'contract').summary.settled, mc.summary.settled)
// 지급 예정일(정산 마스터와 같은 규칙): 송금일은 그 달 마지막 평일, 묶음 생성일(송금일 3평일 전) 이후면 다음 달. 대기(입금 전)는 max(계약 입금 예정일, 오늘)의 다음 달 송금일(노션 규칙, 인혁 261110)
const due = (d) => new Map([['c', { ...base, id: 'c', code: 'c', method: '잔금 100%', postDue: d }]])
assert.equal(payoutDue(pay({ status: '대기', contractId: 'c' }), due('2026-10-20'), '2026-10-10'), '2026-11-30')
assert.equal(payoutDue(pay({ status: '대기', contractId: 'c' }), due('2026-10-29'), '2026-10-10'), '2026-11-30')
assert.equal(payoutDue(pay({ status: '대기', contractId: 'c' }), due('2026-10-30'), '2026-10-10'), '2026-11-30')
assert.equal(payoutDue(pay({ status: '대기', contractId: 'c' }), due('2026-05-10'), '2026-05-01'), '2026-06-30')
assert.equal(payoutDue(pay({ status: '송금 가능' }), due(null), '2026-02-10'), '2026-02-27') // 2/28 토
assert.equal(payoutDue(pay({ status: '송금 가능' }), due(null), '2026-10-26'), '2026-10-30')
assert.equal(payoutDue(pay({ status: '송금 가능' }), due(null), '2026-10-27'), '2026-11-30') // 묶음 생성일 당일부터 다음 회차
assert.equal(payoutDue(pay({ status: '보류', contractId: 'c' }), due('2026-10-20'), '2026-10-10'), null)
// 송금 진행 중: 요청일 달의 송금일(비정기 요청도 같은 회차로)
assert.equal(payoutDue(pay({ status: '모인 접수', reqDate: '2026-10-27' }), due(null), '2026-10-27'), '2026-10-30')
assert.equal(payoutDue(pay({ status: '원화 이체 대기', reqDate: '2026-10-29' }), due(null), '2026-10-29'), '2026-10-30')
assert.equal(payoutDue(pay({ status: '모인 접수', reqDate: '2026-10-26' }), due(null), '2026-10-26'), '2026-10-30')
assert.equal(payoutDue(pay({ status: '모인 접수', reqDate: '2026-10-07' }), due(null), '2026-10-07'), '2026-10-30')
assert.equal(payoutDue(pay({ status: '모인 접수', reqDate: '2026-05-26' }), due(null), '2026-05-26'), '2026-05-29') // 5/31 일, 송금일 5/29 금, 3영업일 전 5/26 화
// 노션 송금 예정일(dueOn): 송금 가능, 대기는 그대로(지난 날이어도), 없으면 기존 계산. 송금 완료, 송금 접수 행은 기록 우선, 임의만 따름. 보류는 없음
assert.equal(payoutDue(pay({ status: '대기', contractId: 'c', dueOn: '2026-12-31' }), due('2026-10-20'), '2026-10-10'), '2026-12-31')
assert.equal(payoutDue(pay({ status: '송금 가능', dueOn: '2026-09-30' }), due(null), '2026-10-10'), '2026-09-30')
assert.equal(payoutDue(pay({ status: '대기', contractId: 'c', dueOn: null }), due('2026-10-20'), '2026-10-10'), '2026-11-30')
assert.equal(payoutDue(pay({ status: '대기', contractId: 'c' }), due('2026-12-31'), '2026-11-10'), '2027-01-29') // 1/31 일
assert.equal(payoutDue(pay({ status: '대기', contractId: 'c' }), due('2026-09-30'), '2026-11-10'), '2026-12-31') // 정산일 지난 미입금은 오늘 기준
// 송금 진행 중인데 송금 예정일이 지남(flightLate): 자금 캘린더는 지남(월 누적에서 뺌), 정산 마스터는 「지났는데」 패널. 예정일 당일, 송금 가능, 대기는 해당 없음
{
  const fl = pay({ id: 'fl', name: 'F', status: '원화 이체 대기', amount: 100, reqDate: '2026-12-08', dueOn: '2026-12-10', dueManual: true })
  assert.equal(flightLate(fl, '2026-12-10', '2026-12-13'), true)
  assert.equal(flightLate(fl, '2026-12-13', '2026-12-13'), false)
  assert.equal(flightLate({ ...fl, status: '모인 접수' }, '2026-12-10', '2026-12-13'), true)
  assert.equal(flightLate({ ...fl, status: '송금 가능' }, '2026-12-10', '2026-12-13'), false)
  assert.equal(flightLate(fl, null, '2026-12-13'), false)
  const [late] = calendarMonth([], [fl], R, '2026-12', '2026-12-13')
  assert.equal(late.state, 'late')
  assert.equal(dailyBalance([late], '2026-12')[30], 0)
  const [early] = calendarMonth([], [fl], R, '2026-12', '2026-12-09')
  assert.equal(early.state, 'flight')
  assert.equal(dailyBalance([early], '2026-12')[30], -100)
}
// 마감한 달 보고서 줄을 지도(tree_months) 값으로: 계약 단위 줄이 있으면 값, 목표, 색을 바꾸고(지급 덜 붙은 칸은 색 끔), 옛 안건 수로 센 줄은 집계일을 붙임
{
  const row = (label, value, note = '', o = {}) => ({ group: '', label, value, target: '', mtd: '', note, rate: null, light: null, ...o })
  const rep = [row('안건 수', '10건', '계약 기준', { target: '9건', light: 'green', weeks: ['1'] }), row('인건비 ÷ 공헌이익', '50.0%', '1월 계약 10건'), row('수주 질', '3/7건 (42.9%)', '지급 연결 7/10건만 셈'), row('인당 매출', '100만', '1월, 정본')]
  const tree = [row('안건 수(계약 단위)', '12건', '1월 계약 12건', { target: '9건 이상', light: 'green' }), row('공헌이익률(계약 단위)', '30.0%', '1월', { light: 'green', partial_cost: true })]
  const f = freshRows([...rep, row('공헌이익률', '31.0%', '1월 계약 10건', { light: 'green' })], tree, '2026-02-07')
  assert.deepEqual([f[0].value, f[0].target, f[0].note, f[0].weeks], ['12건', '9건 이상', '1월 계약 12건', ['1']])
  assert.deepEqual(f.slice(1, 4).map((r) => r.note), ['1월 계약 10건, 2/7 집계', '지급 연결 7/10건만 셈, 2/7 집계', '1월, 정본'])
  assert.deepEqual([f[4].value, f[4].light], ['30.0%', null])
  assert.equal(freshRows(rep, undefined, '2026-02-07'), rep)
  assert.equal(freshRows(rep, [row('안건 수(계약 단위)', '10건')], '2026-02-07')[1].note, '1월 계약 10건')
}
assert.equal(payoutDue(pay({ status: '대기', contractId: 'c', dueOn: '2026-11-30' }), due('2026-09-30'), '2026-11-10'), '2026-11-30')
assert.equal(payoutDue(pay({ status: '송금 가능', dueOn: null }), due(null), '2026-10-27'), '2026-11-30')
assert.equal(payoutDue(pay({ status: '송금 완료', sentDate: '2026-10-30', dueOn: '2026-11-30', dueManual: true }), due(null), '2026-11-10'), '2026-10-30')
assert.equal(payoutDue(pay({ status: '모인 접수', reqDate: '2026-11-10', dueOn: '2026-09-30' }), due(null), '2026-11-10'), '2026-11-30')
assert.equal(payoutDue(pay({ status: '원화 이체 대기', reqDate: '2026-11-02', dueOn: '2026-11-15', dueManual: true }), due(null), '2026-11-10'), '2026-11-15')
assert.equal(payoutDue(pay({ status: '보류', dueOn: '2026-09-30' }), due(null), '2026-11-10'), null)
// 임의 날짜는 캘린더 출금 줄 설명에 「송금 예정일 임의」
const mc2 = calendarMonth([], [pay({ id: '6', name: 'G', amount: 10, status: '송금 가능', deduction: '해외 송금', dueOn: '2026-11-15', dueManual: true }), pay({ id: '5', name: 'H', amount: 10, status: '송금 가능', deduction: '해외 송금', dueOn: '2026-11-16' })], R, '2026-11', '2026-11-10')
assert.deepEqual(mc2.map((x) => [x.title, x.date, x.state, x.sub, x.manual]), [['G', '2026-11-15', 'due', '송금 예정일 임의', true], ['H', '2026-11-16', 'due', '', false]])
// 원화 이체 대기(flight)의 임의 날짜도 칸 「임의」 플래그(manual), 잔고에는 그대로 들어감
const mc3 = calendarMonth([], [pay({ id: 'k', name: 'K', amount: 10, status: '원화 이체 대기', deduction: '사업소득 3.3%', reqDate: '2026-11-02', dueOn: '2026-11-15', dueManual: true })], R, '2026-11', '2026-11-10')
assert.deepEqual(mc3.map((x) => [x.date, x.state, x.manual]), [['2026-11-15', 'flight', true]])
assert.equal(dailyBalance(mc3, '2026-11')[14], -(netPayoutKrw(pay({ amount: 10, deduction: '사업소득 3.3%' }), R) ?? 0))
// 사람 확인으로 막힌 행만 캘린더 출금 예정에서 뺌(카드 note가 같은 판정으로 건수, 금액을 셈)
assert.equal(calBlocked(pay({ status: '대기', blocked: ['계좌 없음'] })), true)
assert.equal(calBlocked(pay({ status: '대기', blocked: ['수금 미완료'] })), false)
assert.equal(calBlocked(pay({ status: '송금 완료', blocked: ['출금 확인 필요'] })), false)
// 캘린더: 입금된 회차는 입금일, 안 된 회차는 예정일(지났으면 late), 지급은 지급 예정일
// 지급은 송금 가능(고객사 입금 완료) due, 대기(고객사 입금 전) wait로 나눔
const cal = calendarMonth([{ ...contracts[0], postDue: '2026-01-20' }], [pay({ id: '9', name: 'W', amount: 40, status: '대기', contractId: 'a' }), pay({ id: '8', name: 'R', amount: 30, status: '송금 가능' })], R, '2026-01', '2026-01-15')
assert.deepEqual(cal.map((x) => [x.kind, x.state, x.date, x.krw]), [['in', 'done', '2026-01-10', 500], ['in', 'due', '2026-01-20', 500], ['out', 'due', '2026-01-30', 30]]) // 1/31 토
// 대기(입금 전) W는 입금 예정 1/20의 다음 달 송금일
assert.deepEqual(calendarMonth([{ ...contracts[0], postDue: '2026-01-20' }], [pay({ id: '9', name: 'W', amount: 40, status: '대기', contractId: 'a' })], R, '2026-02', '2026-01-15').map((x) => [x.kind, x.state, x.date, x.krw]), [['out', 'wait', '2026-02-27', 40]])
// 잔고: 월초 0, 날짜별 누적. 예정일 지남, 정산일 임의, 서명 전 계약은 빼고 1/31 토는 1/30 값 유지
const bal = dailyBalance([...cal, { kind: 'out', state: 'wait', date: '2026-01-30', krw: 40 }, { kind: 'in', state: 'late', date: '2026-01-05', krw: 999 }, { kind: 'in', state: 'unsigned', date: '2026-01-06', krw: 999 }, { kind: 'in', state: 'guess', date: '2026-01-07', krw: 999 }, { kind: 'out', state: 'guess', date: '2026-01-30', krw: 999 }], '2026-01')
assert.deepEqual([bal.length, bal[0], bal[9], bal[18], bal[19], bal[29], bal[30]], [31, 0, 500, 500, 1000, 930, 930])
// 비고 「정산일 임의」 계약: 입금 예정과 그 날짜를 따르는 대기 지급은 guess, 날짜가 지나면 확정 정산일과 같이 late(인혁 261120)
const gs = calendarMonth([{ ...contracts[0], postDue: '2026-01-05', dueGuess: true }], [pay({ id: '9', name: 'W', amount: 40, status: '대기', contractId: 'a' })], R, '2026-01', '2026-01-15')
assert.deepEqual(gs.map((x) => [x.kind, x.state, x.date]), [['in', 'late', '2026-01-05'], ['in', 'done', '2026-01-10']])
assert.deepEqual(calendarMonth([{ ...contracts[0], postDue: '2026-01-05', dueGuess: true }], [pay({ id: '9', name: 'W', amount: 40, status: '대기', contractId: 'a' })], R, '2026-02', '2026-01-15').map((x) => [x.kind, x.state, x.date]), [['out', 'guess', '2026-02-27']])
// 서명 전 계약(코드 없음)은 unsigned로 정산일에, 입금 끝난 계약의 대기 지급은 이번 달 말일 docs
const us = calendarMonth([{ ...contracts[0], id: 'u', code: '', unsigned: true, preDate: null, postDue: '2026-01-20' }, { ...contracts[0], id: 'd', postDate: '2026-01-12' }], [pay({ id: '7', name: 'D', amount: 20, status: '대기', contractId: 'd' })], R, '2026-01', '2026-01-15')
assert.deepEqual(us.map((x) => [x.kind, x.state, x.date]), [['in', 'done', '2026-01-10'], ['in', 'done', '2026-01-12'], ['in', 'unsigned', '2026-01-20'], ['out', 'docs', '2026-01-30']])
// 들어옴은 합계(부가세 포함) 우선, 엔화 합계는 환율
const ct = calendarMonth([{ ...contracts[0], totalKrw: 1100 }, { ...contracts[1], totalJpy: 100, postDue: '2026-01-25' }], [], R, '2026-01', '2026-01-15')
assert.deepEqual(ct.map((x) => [x.date, x.krw]), [['2026-01-10', 550], ['2026-01-25', 1000]])
// 실지급액: 원화 사업소득 3.3%만 공제(원 단위 반올림), 세금계산서와 외화는 그대로
assert.equal(netPayoutKrw(pay({ amount: 1000000, deduction: '사업소득 3.3%' }), R), 967000)
assert.equal(netPayoutKrw(pay({ amount: 123456, deduction: '사업소득 3.3%' }), R), 123456 - 4074)
assert.equal(netPayoutKrw(pay({ amount: 1100000, deduction: '세금계산서' }), R), 1100000)
assert.equal(netPayoutKrw(pay({ amount: 400000, deduction: '세금계산서', vat: '별도' }), R), 440000) // 플라이트 7/31 은행 출금 440,000원
assert.equal(netPayoutKrw(pay({ amount: 1100000, deduction: '세금계산서', vat: '포함' }), R), 1100000)
// 원가·정산은 공급가: VAT 포함 세금계산서는 1.1로 나눔, 별도는 지급액 그대로(지엠엘에스 #345 1,782,000 → 1,620,000)
assert.equal(payoutKrw(pay({ amount: 1782000, deduction: '세금계산서', vat: '포함' }), R), 1620000)
assert.equal(payoutKrw(pay({ amount: 400000, deduction: '세금계산서', vat: '별도' }), R), 400000)
assert.equal(netPayoutKrw(pay({ currency: 'JPY', amount: 100, deduction: '해외 송금', krwBilled: 950 }), R), 950)
const fl = calendarMonth([], [pay({ id: 'f', name: 'F', amount: 10, status: '모인 접수', reqDate: '2026-01-05' })], R, '2026-01', '2026-01-15')
assert.deepEqual(fl.map((x) => [x.state, x.date]), [['flight', '2026-01-30']]) // 요청일 1/5도 1월 회차 송금일
// 운영 대시보드 시트: 코드는 첫 칸(머리글 「F」), 진행 전·DB에 있는 코드는 빠짐. DB 고아 행과 법인명+금액이 같은 행은 중복 후보로 적되 집계에 포함
const H = ['F', '법인명', '브랜드명', '운영-status', '담당자-정', '계약 금액 / 원 (부가세X)', '계약 금액 / 엔 (부가세X)', '계약 금액 / USD (부가세X)', '계약일자', '선금 정산일', '잔금 정산일']
const dbM = { ...base, id: 'm', code: '2609-O-M-001', method: '선금+잔금', supplyKrw: 100 }
const dbN = { ...base, id: 'n', code: '2609-O-N-001', method: '선금+잔금', supplyKrw: 100, preDate: '2026-09-01' }
const dbS = { ...base, id: 's', code: '2606-S-S-001', method: '잔금 100%', supplyKrw: null, supplyJpy: null }
const dbZ = { ...base, id: 'z', code: '2607-O-Z-001', method: '잔금 100%', supplyKrw: null, supplyJpy: null }
const sh = sheetContracts([H,
  ['2604-S-K-001', '주식회사 케이', 'K', '진행 완료', '소희', '', '', '$1,000', '2026. 4. 1', '', '2026. 5. 7'],
  ['2604-S-W-001', 'W', 'W', '진행 전', '', '₩500', '', '', '', '', ''],
  ['2604-S-A-001', 'A', 'A', '진행 완료', '', '₩700', '', '', '', '', ''],
  ['2604-S-D-002', '(주) 디 랩', 'D', '진행 중', '', '\uFEFF₩1,234,000', '', '', '', '2026. 4. 2', ''],
  ['', '코드없음', 'E', '진행 완료', '', '₩300', '', '', '', '', '2026. 6. 1'],
  ['TBD-V-레디영약국-001', '레디', 'R', '', '', '₩200', '', '', '', '2026. 6. 2', ''],
  ['R123', 'DB에 있음', 'X', '진행 완료', '', '₩900', '', '', '', '', ''],
  ['', '드랍', 'Y', '드랍', '', '₩900', '', '', '', '', ''],
  ['2609-O-M-001', 'M', 'M', '진행 완료', '', '₩100', '', '', '', '2026. 9. 3', '2026. 9. 30'],
  ['2609-O-N-001', 'N', 'N', '진행 완료', '', '₩100', '', '', '', '2026. 9. 4', '2026. 9. 29'],
  ['2606-S-S-001', 'S', 'S', '진행 완료', '', '', '¥100,000', '', '', '', ''],
  ['2607-O-Z-001', 'Z', 'Z', '진행 완료', '', '', '', '', '', '', ''],
], [{ ...base, id: 'a', code: '2604-S-A-001', supplyKrw: 700 }, { ...base, id: 'd', code: '2604-S-D-001', corp: '디랩 주식회사', supplyKrw: 1234000 }, { ...base, id: 'r', code: 'R123', supplyKrw: 900 }, dbM, dbN, dbS, dbZ])
assert.deepEqual(sh.dups, ['2604-S-D-002'])
assert.equal(sheetContracts([H, ['2604-V-와이톤-001', '와이톤', 'Q', '진행 완료', '', '₩1,200,000', '', '', '', '', '2026. 5. 20']], []).contracts.length, 0) // 같은 계약으로 대조된 코드는 더하지 않음
// 서명 전 봇 계약(코드 없음)과 법인명이 같은 시트 행은 코드 유무와 무관하게 더하지 않음
const shU = sheetContracts([H,
  ['2610-S-주식회사 와이톤-001', '주식회사 와이톤', 'Maxim', '진행 중', '', '₩3,290,000', '', '', '', '', ''],
  ['', '(주)와이톤', 'Maxim', '진행 중', '', '₩1,000', '', '', '', '', ''],
  ['', '네오', 'N', '진행 중', '', '₩5,600,000', '', '', '', '', ''],
], [{ ...base, id: 'u', code: '', unsigned: true, corp: '주식회사 와이톤', supplyKrw: 4173400 }, { ...base, id: 'e', code: '', unsigned: true, corp: '' }])
assert.deepEqual([shU.contracts.map((c) => c.corp), shU.codeless], [['네오'], 1])
assert.equal(sh.codeless, 2)
assert.deepEqual(sh.contracts.map((c) => [c.id, c.code, c.supplyUsd ?? c.supplyKrw, c.method, c.postDate, c.source]), [
  ['sheet:2604-S-K-001', '2604-S-K-001', 1000, '잔금 100%', '2026-05-07', 'sheet'],
  ['sheet:2604-S-D-002', '2604-S-D-002', 1234000, '선금 100%', null, 'sheet'], // 중복 후보도 집계에 포함
  ['sheet-row:6', '시트 6', 300, '잔금 100%', '2026-06-01', 'sheet'], // 코드 없는 행
  ['sheet-row:7', 'TBD-V-레디영약국-001', 200, '선금 100%', null, 'sheet'], // 형식 다른 코드, status 빈칸
])
// DB 계약 입금일은 시트 정산일로 채우지 않음(입금일은 은행 확정 줄로만, Leo 261029)
assert.deepEqual([dbM.preDate, dbM.postDate, dbN.preDate, dbN.postDate], [null, null, '2026-09-01', null])
// 공급가(원, 엔) 둘 다 빈 DB 계약만 시트 계약 금액으로 채움. DB 공급가 있는 계약(dbM 100원)은 그대로, 시트에도 금액 없으면 계속 비어 공급가 없는 계약
assert.deepEqual([dbS.supplyJpy, dbS.supplyFrom, dbZ.supplyKrw, dbZ.supplyJpy, dbZ.supplyFrom, dbM.supplyKrw, dbM.supplyFrom, sh.supplyFrom], [100000, 'sheet', null, null, undefined, 100, undefined, ['2606-S-S-001']])
assert.equal(buildModel(sh.contracts.slice(0, 1), [], R, { year: 2026, month: 5 }).summary.revenue, 1000 * 1000) // 달러 × 환율
// 시트 계약은 지급 연결 전이라 마진, 마진율, 담당자 마진율에서 빠짐(매출, 담당자 공급가에는 듦)
const ms = buildModel([...contracts, { ...sh.contracts[0], contractDate: '2026-01-02' }], payouts, R, { year: 2026, month: null })
assert.deepEqual([ms.summary.margin, ms.summary.marginRate], [m.summary.margin, m.summary.marginRate])
// 오늘 뒤 입금일은 받을 돈(그 날이 예정일), 매출 아님
const futC = [{ ...base, id: 'f', code: '2610-S-F-001', method: '잔금 100%', supplyKrw: 700, postDate: '2026-10-30', contractDate: '2026-10-01' }]
const fut = buildModel(futC, [], R, { year: 2026, month: null }, '2026-10-12')
assert.deepEqual([fut.summary.revenue, fut.summary.receivable, fut.receivables.open[0].due], [0, 700, '2026-10-30'])
assert.equal(buildModel(futC, [], R, { year: 2026, month: null }, '2026-10-31').summary.revenue, 700) // 그 날이 지나면 매출
// 「매출 제외」 계약은 매출, 받을 돈에서 빠짐
assert.equal(buildModel([...futC, { ...futC[0], id: 'x', code: '2610-S-X-001', excluded: true }], [], R, { year: 2026, month: null }, '2026-10-12').summary.receivable, 700)
console.log('model check ok')

// 외화 공급가: 입금된 몫은 입금일 환율(일요일 3/8은 앞선 금요일 3/6), 입금 전 몫은 오늘 환율
const RD = { ...R, daily: { JPY: { '2026-03-06': 9 } } }
const jc = { ...base, id: 'j', code: '2603-S-J-001', method: '잔금 100%', supplyKrw: null, supplyJpy: 100, postDate: '2026-03-08', contractDate: '2026-03-01' }
assert.equal(buildModel([jc], [], RD, { year: 2026, month: null }, '2026-10-28').summary.revenue, 900)
assert.equal(buildModel([{ ...jc, postDate: null }], [], RD, { year: 2026, month: null }, '2026-10-28').summary.receivable, 1000)
// 자금 캘린더 입금됨도 입금일 환율(엔화 공급가, 엔화 합계 모두), 입금 전 회차는 오늘 환율(261113 감사)
assert.deepEqual(calendarMonth([jc, { ...jc, id: 'jt', totalJpy: 110 }], [], RD, '2026-03', '2026-10-28').map((x) => [x.state, x.krw]), [['done', 990], ['done', 900]])
assert.deepEqual(calendarMonth([{ ...jc, postDate: null, postDue: '2026-11-30' }], [], RD, '2026-11', '2026-10-28').map((x) => [x.state, x.krw]), [['due', 1000]])
// 요청일 없는 모인 접수, 원화 이체 대기는 오늘이 든 달의 송금일(정산 람다 portal.due와 같은 규칙)
assert.equal(payoutDue(pay({ status: '원화 이체 대기', reqDate: null }), new Map(), '2026-11-13'), '2026-11-30')

if (process.argv.includes('--live')) {
  // source.ts는 Next 방식대로 '../supabase/admin'을 확장자 없이 부름: node에서 풀리도록 상대 경로에 .ts를 붙여 다시 찾음
  const { registerHooks } = await import('node:module')
  registerHooks({ resolve: (spec, ctx, next) => {
    try { return next(spec, ctx) } catch (e) { if (spec.startsWith('.') && !spec.endsWith('.ts')) return next(`${spec}.ts`, ctx); throw e }
  } })
  const { loadFinance } = await import('./source.ts')
  const d = await loadFinance(process.env)
  const cnt = (xs, f) => xs.reduce((a, x) => ((a[f(x)] = (a[f(x)] ?? 0) + 1), a), {})
  console.log('contracts', d.contracts.length, 'expense', d.contracts.filter((c) => c.isExpense).length,
    'jpySupply', d.contracts.filter((c) => c.supplyJpy != null).length, 'methods', cnt(d.contracts, (c) => c.method))
  console.log('payouts', d.payouts.length, 'status', cnt(d.payouts, (p) => p.status),
    'noContract', d.payouts.filter((p) => !p.contractId).length, 'sentDate', d.payouts.filter((p) => p.sentDate).length)
  const live = buildModel(d.contracts, d.payouts, R, { year: 2026, month: null })
  console.log('gaps', JSON.stringify(live.gaps), 'contracts2026', live.contracts.length, 'creators2026', live.creators.length, 'owners', live.owners.length)
}

// 안건 표 입금 예정일, 초과 기간: 받지 않은 회차의 가장 이른 정산일과 오늘까지 지난 날수
{
  const cs = [
    { ...base, id: 'd1', code: '2609-S-D-001', method: '선금+잔금', supplyKrw: 100, preText: '50', postText: '50', preDate: '2026-09-01', postDue: '2026-10-08', contractDate: '2026-09-01' },
    { ...base, id: 'd2', code: '2609-S-D-002', method: '잔금 100%', supplyKrw: 100, postDate: '2026-09-20', postDue: '2026-09-10', contractDate: '2026-09-01' },
    { ...base, id: 'd3', code: '2609-S-D-003', method: '잔금 100%', supplyKrw: 100, contractDate: '2026-09-01' },
  ]
  const rs = Object.fromEntries(buildModel(cs, [], R, { year: 2026, month: null }, '2026-10-18').contracts.map((x) => [x.c.id, x]))
  assert.deepEqual([rs.d1.open, rs.d1.due, rs.d1.overdue], [true, '2026-10-08', 10])
  assert.deepEqual([rs.d2.open, rs.d2.due, rs.d2.overdue], [false, null, null])
  assert.deepEqual([rs.d3.open, rs.d3.due, rs.d3.overdue], [true, null, null])
}

// 공급가 0원 계약은 수금 완료로 봄: 받을 돈, 입금 예정일, 초과 기간, 입금일 없음 점검에서 빠짐
{
  const cs = [{ ...base, id: 'z', code: '2604-V-Z-001', method: '잔금 100%', supplyKrw: 0, postDue: '2026-05-31', contractDate: '2026-04-01' }]
  const mz = buildModel(cs, [], R, { year: 2026, month: null }, '2026-10-18')
  assert.deepEqual([mz.contracts[0].open, mz.contracts[0].due, mz.contracts[0].overdue], [false, null, null])
  assert.equal(mz.receivables.open.length, 0)
  assert.equal(mz.gaps.noDeposit, 0)
  assert.equal(calendarMonth(cs, [], R, '2026-05', '2026-10-18').length, 0)
}

// 같은 수취인(계좌)은 이름이 달라도 한 크리에이터, 이름은 가장 최근 지급의 이름(Leo 261102 UEDA FUKA = OKANO FUKA)
{
  const ps = [pay({ id: 'u1', pid: 366, name: 'UEDA FUKA', payeeId: 'acc', amount: 10, sentDate: '2026-03-31' }), pay({ id: 'o1', pid: 1155, name: 'OKANO FUKA', payeeId: 'acc', amount: 20, sentDate: '2026-04-22' }), pay({ id: 'n1', pid: 9, name: 'OKANO FUKA', amount: 5, sentDate: '2026-04-01' })]
  const mp = buildModel(contracts, ps, R, { year: 2026, month: null })
  const r = mp.creators.find((c) => c.key === 'acc')
  assert.deepEqual([r.name, r.aliases, r.paid, r.paidCount], ['OKANO FUKA', ['UEDA FUKA'], 30, 2])
  assert.equal(mp.creators.length, 2) // 수취인 없는 같은 이름 행은 이름 키로 따로
}

// 받을 돈, 줄 돈은 부가세 포함 현금, 입금 전 회차는 은행 원장 일부 입금을 뺌(Leo 261105). 매출, 마진, 정산은 공급가 그대로
{
  const L = (page, part, kind, amount, extra = {}) => ({ db: 'contract', page, part, kind, amount, ...extra })
  const T = '2026-11-05'
  const ri = { ...base, id: 'ri', code: '2609-O-리리더스-001', method: '잔금 100%', supplyKrw: 1000000, totalKrw: 1100000, postDue: '2026-10-02', contractDate: '2026-09-01' }
  const ga = { ...base, id: 'ga', code: '2608-V-가이아랩스-001', method: '잔금 100%', supplyKrw: 18000000, totalKrw: 19800000, postDue: '2026-09-30', contractDate: '2026-08-01' }
  const pl = { ...base, id: 'pl', code: '2610-S-PL-001', method: '잔금 100%', supplyKrw: 500000, totalKrw: 550000, postDue: '2026-11-30', contractDate: '2026-10-01' }
  const sp = { ...base, id: 'sp', code: '2610-S-SP-001', method: '선금+잔금', supplyKrw: 2000000, totalKrw: 2200000, preText: '1,000,000', postText: '1,000,000', postDue: '2026-12-31', contractDate: '2026-10-01' }
  const links = [
    L('ri', '잔금', '공급가', 1000000), L('ga', '잔금', '공급가', 18000000),
    L('sp', '선금', '공급가', 1000000), L('sp', '잔금', '부가세', 50000, { ambiguous: true }), { db: 'contract', page: 'sp', part: '잔금' }, L('sp', '잔금', '전액', 1100000),
  ]
  const mv = buildModel([ri, ga, pl, sp], [], R, { year: 2026, month: null }, T, 'cash', links)
  assert.deepEqual(mv.receivables.open.map((o) => [o.c.id, o.krw]), [['ga', 1800000], ['ri', 100000], ['pl', 550000], ['sp', 1100000], ['sp', 100000]]) // 예정일 없는 sp 선금이 뒤. 일반 회차는 합계 × 몫 − 일부 입금, 선금+잔금은 회차별로만
  assert.deepEqual(Object.fromEntries(mv.receivables.open.filter((o) => o.c.id !== 'sp').map((o) => [o.c.id, o.bankPaid ?? 0])), { ga: 18000000, ri: 1000000, pl: 0 }) // 일부 입금 뒤 남은 회차 표시(미수 표)
  assert.equal(mv.summary.receivable, 1800000 + 100000 + 550000 + 1200000)
  assert.equal(mv.gaps.bankAmbiguous, 1) // 사람 판정 필요는 빼지 않고 셈만
  assert.deepEqual(mv.receivables.open.filter((o) => o.c.id === 'sp').map((o) => o.part), ['잔금', '선금']) // 회차 이름(받을 돈 API, 미수 알림)
  // 매출, 마진은 원장과 무관(공급가)
  const m0 = buildModel([ri, ga, pl, sp], [], R, { year: 2026, month: null }, T, 'cash')
  assert.deepEqual([mv.summary.revenue, mv.summary.margin, mv.monthly], [m0.summary.revenue, m0.summary.margin, m0.monthly])
  assert.equal(m0.summary.receivable, 1100000 + 19800000 + 550000 + 2200000) // 원장 없으면 합계 전액
  // 다 낸 회차(일부 입금 합이 남은 금액 이상)는 받을 돈에서 빠짐
  assert.equal(buildModel([ri], [], R, { year: 2026, month: null }, T, 'cash', [L('ri', '잔금', '공급가', 1000000), L('ri', '잔금', '부가세', 100000)]).receivables.open.length, 0)
  // 수출바우처: 기관 회차는 공급가 × 몫, 고객사 부가세는 따로(부가세 칸 − 부가세 입금, 사람 판정 필요 제외), 예정일은 가장 이른 입금 전 회차
  const vo = { ...base, id: 'vo', code: '2608-O-이안에프엔씨-001', voucher: 'KOTRA', method: '선금+잔금', supplyKrw: 50000000, totalKrw: 55000000, vatKrw: 5000000, preText: '27,500,000원', postText: '27,500,000원', preDate: '2026-10-06', postDue: '2026-11-30', contractDate: '2026-08-01' }
  const vg = { ...base, id: 'vg', code: '2608-O-가나-001', voucher: '중진공', method: '잔금 100%', supplyKrw: 19650000, totalKrw: 21615000, postDue: '2026-12-31', contractDate: '2026-08-01' }
  const vl = [L('vo', '잔금', '부가세', 2500000), L('vo', '선금', '부가세', 1000000, { ambiguous: true })]
  const mvo = buildModel([vo, vg], [], R, { year: 2026, month: null }, T, 'cash', vl)
  assert.deepEqual(mvo.receivables.open.map((o) => [o.c.id, o.due, o.krw, o.label ?? '']), [
    ['vo', '2026-11-30', 25000000, ''], ['vo', '2026-11-30', 2500000, '부가세(고객사)'],
    ['vg', '2026-12-31', 19650000, ''], ['vg', '2026-12-31', 1965000, '부가세(고객사)'], // 부가세 칸이 비면 원화 공급가 10%
  ])
  assert.equal(mvo.gaps.bankAmbiguous, 1)
  assert.equal(mvo.summary.revenue, 25000000) // 매출은 공급가 그대로(이안 선금)
  assert.deepEqual(buildModel([vg], [], R, { year: 2026, month: null }, T, 'cash', [L('vg', '잔금', '부가세', 1965000)]).receivables.open.map((o) => o.krw), [19650000]) // 다 낸 부가세는 줄 없음
  // 고객사 부가세는 입금됐거나 정산일이 지난 회차 몫만 지금(예정일: 지난 입금 전 회차 정산일, 없으면 마지막 입금일), 나머지는 다음 회차 정산일
  const vat = (cs, ls = []) => buildModel(cs, [], R, { year: 2026, month: null }, T, 'cash', ls).receivables.open.filter((o) => o.label).map((o) => [o.c.id, o.due, o.krw])
  assert.deepEqual(vat([vo]), [['vo', '2026-10-06', 2500000], ['vo', '2026-11-30', 2500000]]) // 원장 입금 없음: 선금 몫은 선금 입금일로 지남
  assert.deepEqual(vat([vo], [L('vo', '선금', '부가세', 3000000)]), [['vo', '2026-11-30', 2000000]]) // 지금 몫을 넘는 입금은 나머지 몫에서
  assert.deepEqual(vat([{ ...vg, postDue: '2026-10-31' }]), [['vg', '2026-10-31', 1965000]]) // 정산일 지난 입금 전 회차
  assert.deepEqual(vat([{ ...vg, postDate: '2026-09-15' }]), [['vg', '2026-09-15', 1965000]]) // 기관 회차 다 받음: 마지막 입금일로 지남
  assert.deepEqual(vat([{ ...vg, contractDate: '2024-12-20' }]), []) // 원장 시작(2025-01-02) 전 계약은 줄 없음
  const mo = buildModel([vg], [], R, { year: 2026, month: null }, T, 'cash', [L('vg', '잔금', '부가세', 2000000)])
  assert.deepEqual([mo.receivables.open.filter((o) => o.label).length, mo.gaps.bankOverpaidVat], [0, 1]) // 부가세 더 들어옴
  assert.equal(mvo.gaps.bankOverpaidVat, 0)
  // 자금 캘린더: 들어올 돈은 같은 남은 금액, 바우처는 기관 공급가와 고객사 부가세 줄
  assert.deepEqual(calendarMonth([vo, vg], [], R, '2026-11', T, vl).map((x) => [x.state, x.date, x.krw, x.sub]), [['due', '2026-11-30', 25000000, ''], ['due', '2026-11-30', 2500000, '부가세(고객사)']])
  assert.deepEqual(calendarMonth([vo], [], R, '2026-10', T, vl).map((x) => [x.state, x.krw]), [['done', 25000000]]) // 기관 입금 회차는 공급가
  assert.deepEqual(calendarMonth([ri], [], R, '2026-10', T, links).map((x) => [x.state, x.krw]), [['late', 100000]])
  // 줄 돈(부가세 포함): 세금계산서 VAT 포함은 지급액, 별도는 + 10%, 3.3%는 공제 전, 보류도 같음. 마진, 정산은 공급가(payoutKrw)
  assert.deepEqual([
    grossPayoutKrw(pay({ amount: 1100000, deduction: '세금계산서', vat: '포함' }), R),
    grossPayoutKrw(pay({ amount: 400000, deduction: '세금계산서', vat: '별도' }), R),
    grossPayoutKrw(pay({ amount: 1000000, deduction: '사업소득 3.3%' }), R),
    grossPayoutKrw(pay({ currency: 'JPY', amount: 100, deduction: '해외 송금', krwBilled: 950 }), R),
  ], [1100000, 440000, 1000000, 950])
  const pc = { ...base, id: 'pc', code: '2610-S-PC-001', method: '잔금 100%', supplyKrw: 3000000, postDate: '2026-10-10', contractDate: '2026-10-01' }
  const mp = buildModel([pc], [
    pay({ id: 'v1', name: 'A', amount: 1100000, deduction: '세금계산서', vat: '포함', status: '대기', contractId: 'pc' }),
    pay({ id: 'v2', name: 'B', amount: 400000, deduction: '세금계산서', vat: '별도', status: '송금 가능', contractId: 'pc' }),
    pay({ id: 'v3', name: 'C', amount: 1000000, deduction: '사업소득 3.3%', status: '보류', contractId: 'pc' }),
    pay({ id: 'v4', name: 'D', amount: 200000, deduction: '세금계산서', vat: '별도', status: '보류', contractId: 'pc' }),
  ], R, { year: 2026, month: null }, T)
  assert.deepEqual([mp.summary.payable, mp.summary.held], [1100000 + 440000, 1000000 + 220000])
  assert.deepEqual(mp.payables.map((b) => [b.label, b.krw]), [['대기', 1100000], ['송금 진행 중', 440000], ['보류', 1220000]])
  assert.equal(mp.contracts[0].margin, 3000000 - (1000000 + 400000 + 1000000 + 200000)) // 원가는 공급가
  assert.equal(mp.summary.revenue, 3000000)
}
console.log('vat check ok')
// 종결(중복, 지급 아님)은 미지급금, 보류, 원가 어디에도 들지 않음(인혁 261106)
const mz = buildModel(contracts, [...payouts, pay({ id: 'c1', name: 'X', amount: 999, contractId: 'a', status: '종결' })], R, { year: 2026, month: null })
assert.deepEqual([mz.summary.payable, mz.summary.held, mz.summary.margin], [m.summary.payable, m.summary.held, m.summary.margin])
assert.ok(!mz.payables.some((b) => b.label === '기타 상태' && b.count))
// 연결 필요 지급: 소급 등록, 종결, 계약 아님은 빼고 그 밖의 계약 없는 지급만
assert.deepEqual([pay({ note: '261113 소급 등록: 25년7월' }), pay({ status: '종결' }), pay({ notContract: true }), pay({ contractId: 'a' }), pay({ note: '확인 필요' })].map(needsLink), [false, false, false, false, true])
// 자금 캘린더 현금: 원장 일부 입금(공급가, 부가세)은 은행 입금일에 들어온 돈, 노션 입금일 회차 줄은 그만큼 뺀 나머지(인혁 261113)
{
  const L = (page, part, kind, amount, at) => ({ db: 'contract', page, part, kind, amount, at })
  const ga = { ...base, id: 'gx', code: '2608-V-GX-001', method: '잔금 100%', supplyKrw: 1000000, totalKrw: 1100000, postDue: '2026-09-30', contractDate: '2026-08-01' }
  const gl = [L('gx', '잔금', '공급가', 1000000, '2026-10-14'), L('gx', '잔금', '부가세', 100000, '2026-11-13')]
  const row = (xs) => xs.map((x) => [x.state, x.date, x.krw])
  // 다 받아 노션 입금일 11/13: 10월에 공급가, 11월엔 부가세만(합계 전액 아님)
  const done = { ...ga, postDate: '2026-11-13' }
  assert.deepEqual(row(calendarMonth([done], [], R, '2026-10', '2026-11-13', gl)), [['done', '2026-10-14', 1000000]])
  assert.deepEqual(row(calendarMonth([done], [], R, '2026-11', '2026-11-13', gl)), [['done', '2026-11-13', 100000]])
  // 부가세 오기 전(입금일 없음): 10월 공급가는 들어온 돈, 남은 부가세는 예정일 지남
  assert.deepEqual(row(calendarMonth([ga], [], R, '2026-10', '2026-11-05', gl.slice(0, 1))), [['done', '2026-10-14', 1000000]])
  assert.deepEqual(row(calendarMonth([ga], [], R, '2026-09', '2026-11-05', gl.slice(0, 1))), [['late', '2026-09-30', 100000]])
  // 입금일 없는 링크(배포 전 캐시)면 예전처럼 노션 입금일에 전액, 돈이 빠지지 않음
  assert.deepEqual(row(calendarMonth([done], [], R, '2026-11', '2026-11-13', gl.map(({ at, ...l }) => l))), [['done', '2026-11-13', 1100000]])
  // 사람 판정 필요(ambiguous), 입금일 없는 줄은 들어온 돈으로 찍지 않음
  assert.deepEqual(row(calendarMonth([done], [], R, '2026-10', '2026-11-13', [{ ...gl[0], ambiguous: true }])), [])
  // 받을 돈은 바뀌지 않음. 매출은 은행에 들어온 공급가만큼(노션 입금일 전이어도, 인혁 261113)
  const mA = buildModel([ga], [], R, { year: 2026, month: null }, '2026-11-05', 'cash', gl.slice(0, 1))
  const mB = buildModel([ga], [], R, { year: 2026, month: null }, '2026-11-05', 'cash', gl.slice(0, 1).map(({ at, ...l }) => l))
  assert.deepEqual([mA.summary.receivable, mA.summary.revenue, mB.summary.revenue], [mB.summary.receivable, 1000000, 0])
  // 수출바우처 고객사 부가세 입금도 은행 입금일에
  const vg = { ...base, id: 'vx', code: '2608-O-VX-001', voucher: '중진공', method: '잔금 100%', supplyKrw: 2000000, totalKrw: 2200000, postDate: '2026-10-20', contractDate: '2026-08-01' }
  assert.deepEqual(calendarMonth([vg], [], R, '2026-10', '2026-11-05', [L('vx', '잔금', '부가세', 200000, '2026-10-02')]).map((x) => [x.date, x.krw, x.sub]), [['2026-10-02', 200000, '부가세(고객사) 입금'], ['2026-10-20', 2000000, '']])
}
console.log('cash calendar check ok')
// 개요 현금 매출: 원장 공급가 일부 입금은 은행 입금일의 매출, 노션 입금일엔 나머지만. 크리에이터 매출 몫, 원가 비율도 같은 날짜(인혁 261113)
{
  const L = (page, part, kind, amount, at) => ({ db: 'contract', page, part, kind, amount, at })
  const gx = { ...base, id: 'gx', code: '2608-V-GX-001', method: '잔금 100%', supplyKrw: 1000000, totalKrw: 1100000, postDate: '2026-11-13', postDue: '2026-09-30', contractDate: '2026-08-01' }
  const gl = [L('gx', '잔금', '공급가', 1000000, '2026-10-14'), L('gx', '잔금', '부가세', 100000, '2026-11-13')]
  const T = '2026-11-13'
  const rev = (cs, ps, mo, ls) => buildModel(cs, ps, R, { year: 2026, month: mo }, T, 'cash', ls)
  assert.deepEqual([rev([gx], [], 10, gl).summary.revenue, rev([gx], [], 11, gl).summary.revenue], [1000000, 0]) // 공급가는 10월, 11월 부가세는 매출 아님
  assert.deepEqual([rev([gx], [], 10, gl.map(({ at, ...l }) => l)).summary.revenue, rev([gx], [], 11, gl.map(({ at, ...l }) => l)).summary.revenue], [0, 1000000]) // 입금일 없는 링크(옛 캐시)는 예전처럼
  // 부가세 미입금(노션 입금일 없음)이어도 들어온 공급가는 매출
  assert.equal(rev([{ ...gx, postDate: null }], [], 10, gl.slice(0, 1)).summary.revenue, 1000000)
  // 크리에이터 매출 몫, 원가도 10월로(마진 짝 유지)
  const ps = [pay({ id: 'cx', name: 'CX', amount: 400000, contractId: 'gx', sentDate: '2026-11-20' })]
  const c10 = rev([gx], ps, 10, gl).creators.find((x) => x.name === 'CX'), c11 = rev([gx], ps, 11, gl).creators.find((x) => x.name === 'CX')
  assert.deepEqual([c10?.revenue, c11?.revenue ?? 0], [1000000, 0])
  // 한 회차 공급가 몫을 넘는 원장 공급가는 몫까지만 매출
  assert.equal(rev([{ ...gx, postDate: null }], [], 10, [L('gx', '잔금', '공급가', 1500000, '2026-10-14')]).summary.revenue, 1000000)
  // 원화 아닌 계약은 원장을 쓰지 않음
  const jx = { ...base, id: 'jx', code: '2608-V-JX-001', method: '잔금 100%', supplyKrw: null, supplyJpy: 100, postDate: '2026-11-13', contractDate: '2026-08-01' }
  assert.deepEqual([rev([jx], [], 10, [L('jx', '잔금', '공급가', 1000, '2026-10-14')]).summary.revenue, rev([jx], [], 11, [L('jx', '잔금', '공급가', 1000, '2026-10-14')]).summary.revenue], [0, 1000])
}
console.log('cash revenue check ok')
// 막힌 사유 「출금 확인 필요」는 출금 예정에서 뺌(송금 완료는 그대로)
assert.equal(calendarMonth([], [pay({ id: 'u', name: 'U', amount: 10, status: '대기', deduction: '해외 송금', dueOn: '2026-11-30', blocked: ['수입 계약 없음', '출금 확인 필요'] })], R, '2026-11', '2026-11-10').length, 0)
assert.equal(calendarMonth([], [pay({ id: 'v', name: 'V', amount: 10, status: '대기', deduction: '해외 송금', dueOn: '2026-11-30', blocked: [] })], R, '2026-11', '2026-11-10').length, 1)
// 사람이 풀어야 하는 사유로 막힌 대기는 빼고, 수금 미완료, 송금 예정일 전만 걸린 대기는 그대로
assert.equal(calendarMonth([], [pay({ id: 'w', name: 'W', amount: 10, status: '대기', deduction: '해외 송금', dueOn: '2026-11-30', blocked: ['계약서 확인 필요'] })], R, '2026-11', '2026-11-10').length, 0)
assert.equal(calendarMonth([], [pay({ id: 'x', name: 'X', amount: 10, status: '대기', deduction: '해외 송금', dueOn: '2026-11-30', blocked: ['수금 미완료', '송금 예정일 전'] })], R, '2026-11', '2026-11-10').length, 1)
assert.equal(calendarMonth([], [pay({ id: 'y', name: 'Y', amount: 10, status: '대기', deduction: '해외 송금', dueOn: '2026-11-20', blocked: ['모인 만료'] })], R, '2026-11', '2026-11-10').length, 1)

// 리소스 역산: 9개월 창(이번 달 − 10 ~ − 2), 지급 연결 계약만, 구간별 크리에이터 수와 월 최대 매출
{
  const cs = [
    { ...base, id: 'r1', code: 'R1', method: null, supplyKrw: 1_000_000, contractDate: '2026-03-01' },
    { ...base, id: 'r2', code: 'R2', method: null, supplyKrw: 5_000_000, contractDate: '2026-01-15' },
    { ...base, id: 'r3', code: 'R3', method: null, supplyKrw: 5_000_000, contractDate: '2026-10-01' }, // 최근 두 달이라 뺌
    { ...base, id: 'r4', code: 'R4', method: null, supplyKrw: 2_000_000, contractDate: '2026-04-01' }, // 살아 있는 지급 없음이라 뺌
  ]
  const ps = [
    pay({ id: 'q1', name: 'A', amount: 300_000, contractId: 'r1' }), pay({ id: 'q2', name: 'B', amount: 300_000, contractId: 'r1' }),
    pay({ id: 'q3', name: 'C', amount: 2_000_000, contractId: 'r2' }), pay({ id: 'q4', name: 'C', amount: 0, contractId: 'r2' }),
    pay({ id: 'q5', name: 'D', amount: 100, contractId: 'r3' }), pay({ id: 'q6', name: 'E', amount: 100, contractId: 'r4', status: '종결' }),
  ]
  const { from, to, bands } = resourceBands(cs, ps, R, '2026-11-30')
  assert.deepEqual([from, to], ['2026-01', '2026-09'])
  assert.deepEqual(bands.map((b) => [b.n, b.heads, b.solo, b.supply, b.cm]), [[1, 2, 0, 1_000_000, 400_000], [1, 1, 1, 5_000_000, 3_000_000], [0, 0, 0, 0, 0], [0, 0, 0, 0, 0]])
  assert.deepEqual(resourceBands(cs, ps, R, '2026-11-30').all, { n: 3, supply: 8_000_000 }) // 같은 창 매출 계약 전체: 지급 없는 r4도 셈, 창 밖 r3은 뺌
  // skip(수수료형): 구간 표에서만 빼고 건수는 skipped, all 과 다른 구간은 그대로. 창 밖(r3), 지급 없음(r4)은 원래 안 세니 skipped 에도 안 셈
  const sk = resourceBands(cs, ps, R, '2026-11-30', new Set(['r1', 'r3', 'r4']))
  assert.deepEqual([sk.skipped, sk.bands[0].n, sk.bands[0].heads, sk.bands[1].cm, sk.all.n], [1, 0, 0, 3_000_000, 3])
  assert.equal(resourceBands(cs, ps, R, '2026-11-30').skipped, 0)
  const row = (o) => ({ c: { isExpense: false, excluded: false }, supply: 0, cost: 1, ...o })
  assert.deepEqual([row({}), row({ supply: null }), row({ supply: 1 }), row({ cost: 0 }), row({ c: { isExpense: true } }), row({ c: { excluded: true } })].map(isFee), [true, true, false, false, false, false])
  const all = reverseCap(bands, 40), hi = reverseCap(bands, 40, 3_000_000)
  // 한 달에 비는 자리 = 40 ÷ 운영 기간(구간 기간을 인원으로 가중: 소액 2명, 300만 이상 1명). 전체는 건당 1.5명, 300만 이상은 건당 1명
  const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} != ${b}`)
  near(rotateOf(bands), (2 * ROTATE[0] + ROTATE[1]) / 3)
  const seats = 40 / rotateOf(bands), seatsHi = 40 / ROTATE[1]
  assert.equal(all.perHead, 2_000_000); near(all.sales, 2_000_000 * seats); near(all.deals, seats / 1.5)
  assert.equal(hi.perHead, 5_000_000); near(hi.sales, 5_000_000 * seatsHi); near(hi.deals, seatsHi)
  assert.equal(reverseCap(bands, 40, 10_000_000), null)
  const half = reverseCap(atMix(bands, [0.5, 0.5, 0, 0]), 40) // 건수 같게: 인원 2+1, 공급가 100만+500만
  assert.deepEqual([half.perHead, half.n], [2_000_000, 2])
  const lean = atMix(bands, [0.25, 0.75, 0, 0]) // 전체 2건 중 소액 0.5건, 300만 이상 1.5건
  assert.deepEqual(lean.map((b) => [b.n, b.heads, b.supply]), [[0.5, 1, 500_000], [1.5, 1.5, 7_500_000], [0, 0, 0], [0, 0, 0]])
  // 구간 목표 합 = reverseCap 의 월 매출, 월 건수. 지금 = 실적 ÷ 개월
  const gaps = bandGaps(bands, [0.5, 0.5, 0, 0], 60, 2), cap60 = reverseCap(atMix(bands, [0.5, 0.5, 0, 0]), 60)
  near(gaps.reduce((a, g) => a + g.goal.supply, 0), cap60.sales); near(gaps.reduce((a, g) => a + g.goal.n, 0), cap60.deals)
  // 구간 월 리소스 합 = 한 달에 비는 자리(상한 ÷ 운영 기간), 구간 월 리소스 × 구간 운영 기간 합 = 동시 상한
  near(gaps.reduce((a, g) => a + g.goal.heads, 0), 60 / rotateOf(atMix(bands, [0.5, 0.5, 0, 0])))
  near(gaps.reduce((a, g, i) => a + g.goal.heads * ROTATE[i], 0), 60)
  assert.deepEqual(gaps[1].now, { n: 0.5, heads: 0.5, supply: 2_500_000, cm: 1_500_000 })
  assert.equal(bandGaps(bands.map((b) => ({ ...b, heads: 0 })), [0.5, 0.5, 0, 0], 60, 2), null)
}

// 묶음 단위 원가(261211): 지급이 대표에만 있으면 공급가 비율, 묶음 안 계약마다 자기 지급이 있으면 계약별로 바로
{
  const h = { id: 'h', bundle: null }, m = { id: 'm', bundle: 'h' }, sup = (c) => ({ h: 60, m: 40 })[c.id]
  const g1 = payGroups([h, m], new Map([['h', [{ id: 1 }]]]), sup)
  assert.deepEqual([g1.get('h').share, g1.get('m').share, g1.get('m').ps.length], [0.6, 0.4, 1])
  const g2 = payGroups([h, m], new Map([['h', [{ id: 1 }]], ['m', [{ id: 2 }]]]), sup)
  assert.deepEqual([g2.get('h').share, g2.get('h').ps.map((p) => p.id), g2.get('m').share, g2.get('m').ps.map((p) => p.id)], [1, [1], 1, [2]])
}

// 현금흐름(설계 261213): 고정비 분류, 지난달 반복 추정(세금은 작년 같은 달), 잔액 기준점, 13주 선
{
  assert.equal(ledgerCat('출금', '지급 아님', '급여, 4대 보험', 'X'), 'payroll')
  assert.equal(ledgerCat('출금', '지급 아님', '카드 대금', 'X'), 'card')
  assert.equal(ledgerCat('출금', '지급 아님', '운영비(통신, 공과, 임대, 자문)', '서울시지방세'), 'tax')
  assert.equal(ledgerCat('출금', '지급 아님', '우리 계좌 사이 이체', 'X'), null)
  assert.equal(ledgerCat('출금', '확정', '은행 출금', 'X'), null) // 크리에이터 지급은 지급내역 DB에서
  assert.equal(ledgerCat('입금', '지급 아님', '급여', 'X'), null)
  const L = (at, cat, amount, o = {}) => ({ at: `${at} 10:00:00`, account: '신한 원화', currency: 'KRW', dir: '출금', amount, cat, balance: null, ...o })
  const lines = [L('2026-01-24', 'tax', 500), L('2026-09-10', 'payroll', 80), L('2026-09-30', 'card', 50), L('2026-10-10', 'payroll', 90), L('2026-10-31', 'card', 40), L('2026-11-10', 'payroll', 100), L('2026-11-30', 'card', 30), L('2026-12-10', 'payroll', 110)]
  assert.equal(ledgerEnd(lines), '2026-12-10')
  assert.equal(fixedBase('2026-12-10'), '2026-11')
  assert.equal(fixedBase('2026-11-30'), '2026-11')
  const fx = fixedItems(lines, R, '2026-12-01', '2027-01-31').map((x) => [x.date, x.fixed, x.state, x.krw])
  // 12/10은 원장 실제, 그 뒤만 추정(9~11월 월 합계 중앙값을 11월 날짜에: 급여 80, 90, 100 → 90, 카드 50, 40, 30 → 40). 2월은 범위 밖. 1월 세금은 작년 1월, 11/30 카드는 2월이면 28일로
  assert.deepEqual(fx, [['2026-12-10', 'payroll', 'paid', 110], ['2026-12-30', 'card', 'plan', 40], ['2027-01-10', 'payroll', 'plan', 90], ['2027-01-24', 'tax', 'plan', 500], ['2027-01-30', 'card', 'plan', 40]])
  assert.equal(fixedItems(lines, R, '2027-02-01', '2027-02-28').find((x) => x.fixed === 'card').date, '2027-02-28')
  assert.deepEqual(fixedCheck(lines, R, '2026-11').filter((x) => x.actual || x.plan), [{ cat: 'payroll', actual: 100, plan: 80 }, { cat: 'card', actual: 30, plan: 40 }])
  // 기준점: 신한 원화 잔액 없으면 null, 있으면 그 줄 잔액 + 뒤 줄
  assert.equal(cashAnchor(lines, R), null)
  const withBal = [...lines.slice(0, -1), L('2026-12-09', null, 5, { dir: '입금', balance: 1000 }), lines.at(-1)]
  assert.deepEqual(cashAnchor(withBal, R), { krw: 890, at: '2026-12-10', accounts: [{ account: '신한 원화', at: '2026-12-09', krw: 890 }], missing: [] })
  // 13주 선: 기준점 없으면 오늘 0, 지난 입금은 따로(선 밖), 지난 지급은 오늘, 정산일 임의 입금은 뺌, 입금 0 선은 예정 입금 없이
  const it = (kind, state, date, krw, fixed) => ({ kind, state, date, krw, title: '', sub: '', code: null, contractId: null, notionId: null, fixed })
  const items = [it('in', 'late', '2026-12-01', 70), it('out', 'late', '2026-11-30', 20), it('in', 'due', '2026-12-15', 300), it('in', 'guess', '2026-12-16', 9), it('out', 'plan', '2026-12-30', 30, 'card'), it('out', 'done', '2026-12-01', 99)]
  const o = cashOutlook(items, null, '2026-12-13', 21, 100)
  assert.deepEqual([o.start, o.days[0].plan, o.days[2].plan, o.days[17].plan, o.days[17].floor, o.days[0].out.creator, o.days[17].out.card], [0, -20, 280, 250, -50, 20, 30])
  assert.deepEqual([o.lateIn, o.lateOut, o.skipped, o.low, o.below], [{ n: 1, krw: 70 }, { n: 1, krw: 20 }, { n: 1, krw: 9 }, { date: '2026-12-13', krw: -20 }, null])
  // 기준점이 있으면 원장 마지막 날 잔액에서 시작, 그 뒤 들어온 것도 더함, 기준선 아래 첫날
  const oa = cashOutlook([...items, it('in', 'done', '2026-12-11', 5)], { krw: 100, at: '2026-12-10', accounts: [], missing: [] }, '2026-12-13', 21, 90)
  assert.deepEqual([oa.start, oa.days[0].plan, oa.below], [105, 85, '2026-12-13'])
}

// 정기지출 항목 예정(인혁 261213): 은행으로 낸 항목은 결제일(빈칸이면 낸 달 출금일 중앙값)에 예상 금액, 그 달 이미 냈으면 건너뜀, 그 항목 줄은 운영비 중앙값에서 뺌
{
  assert.deepEqual([payDay('매월 22일(후불)'), payDay('매월 말일'), payDay('')], [22, 31, null])
  const items = [{ name: '4층', names: ['최두성(디에스빌딩)'] }, { name: '라운지', names: ['최두성(디에스빌딩)'] }, { name: '노무사', names: ['에이치엔노동법률컨설팅', 'ＮＨ노동법률'] }, { name: '지성', names: ['주식회사 지성씨엠'] }]
  assert.deepEqual(recurItems('최두성(디에스', items), ['4층', '라운지']) // 은행에 잘려 찍힘, 같은 예금주 두 항목
  assert.deepEqual(recurItems('NH노동법률', items), ['노무사']) // 전각, 반각
  assert.deepEqual(recurItems('주식회사 지성', items), ['지성'])
  assert.deepEqual(recurItems('KT9842822111', items), [])
  const L = (at, amount, items, cat = 'opex') => ({ at: `${at} 10:00:00`, account: '신한 원화', currency: 'KRW', dir: '출금', amount, cat, balance: null, items })
  const lines = [
    L('2026-09-23', 400, ['4층', '라운지']), L('2026-09-23', 300, ['4층', '라운지']), L('2026-09-30', 20, ['노무사']), L('2026-10-30', 20, ['노무사']),
    L('2026-09-05', 100), L('2026-10-05', 50), L('2026-11-05', 80), L('2026-11-28', 9, ['정수기'], 'card'), // 나머지 운영비 100, 50, 80 → 80
    L('2026-12-03', 700, ['4층', '라운지']), L('2026-12-10', 1, null, 'payroll'),
  ]
  const recur = [{ name: '4층', day: 22, krw: 400 }, { name: '라운지', day: 5, krw: 300 }, { name: '노무사', day: null, krw: 20 }, { name: '정수기', day: 20, krw: 9 }, { name: '지성', day: 30, krw: 286 }]
  const fx = fixedItems(lines, R, '2026-12-01', '2027-01-31', recur).filter((x) => x.fixed === 'opex').map((x) => [x.date, x.title, x.state, x.krw])
  // 12월 4층, 라운지는 12/3에 냄(건너뜀). 노무사는 결제일 빈칸 → 9/30, 10/30 → 30일. 정수기(카드), 지성(석 달 원장에 없음)은 따로 안 만듦. 나머지 운영비 80은 11/5 날짜에
  assert.deepEqual(fx, [['2026-12-03', '운영비·기타', 'paid', 700], ['2026-12-30', '노무사', 'recur', 20], ['2027-01-05', '라운지', 'recur', 300], ['2027-01-05', '운영비·기타', 'plan', 80], ['2027-01-22', '4층', 'recur', 400], ['2027-01-30', '노무사', 'recur', 20]])
  // 원장 끝 달에 결제일이 지났는데 안 냈으면 예정일 지남(범위 시작이 그 뒤여도 13주 선에 들어감)
  const late = fixedItems(lines.filter((l) => !l.at.startsWith('2026-12-03')), R, '2026-12-13', '2026-12-31', recur).filter((x) => x.fixed === 'opex').map((x) => [x.date, x.title, x.state])
  assert.deepEqual(late, [['2026-12-05', '라운지', 'late'], ['2026-12-22', '4층', 'recur'], ['2026-12-30', '노무사', 'recur']])
  assert.deepEqual(recurOpenItems([{ name: '지성', date: '2026-10-16', krw: 286, title: '9월분' }]).map((x) => [x.date, x.state, x.fixed, x.title]), [['2026-10-16', 'late', 'opex', '지성 미송금']])
  // 체납(261214): 오늘 날짜, 4대보험은 급여·4대보험, 세금은 세금, 수도는 뺌, 비고의 일부 납부는 뺌. 13주 선은 원장 끝이 오늘이어도 오늘 나감, 고정비 표는 이번 달 예정
  const ar = arrearsItems([{ payee: '국민건강보험', title: '4대 사회보험료 체납 내역', krw: 1000, note: '포털 납부\n일부 납부: 2026-11-03 카드 포털_건강보험공단 1,200원 (원장 ID card:1, 자동)' }, { payee: '국민건강보험', title: '4대 사회보험료 체납', krw: 32379770, note: '일부 납부: 2026-11-03 카드 4,949,632원 (원장 ID card:38181457, 자동)' }, { payee: '역삼세무서장', title: '세금 체납 내역(근로소득세)', krw: 500, note: '홈택스 납부' }, { payee: '강남수도사업소장', title: '상.하수도요금 체납', krw: 30, note: '' }], '2026-12-14')
  assert.deepEqual(ar.map((x) => [x.date, x.state, x.fixed, x.krw, x.title]), [['2026-12-14', 'arrears', 'payroll', 27430138, '국민건강보험 체납'], ['2026-12-14', 'arrears', 'tax', 500, '역삼세무서장 체납']])
  const ao = cashOutlook(ar, { krw: 1e8, at: '2026-12-14', accounts: [], missing: [] }, '2026-12-14', 7)
  assert.deepEqual([ao.days[0].out.payroll, ao.days[0].out.tax, ao.arrears, ao.lateOut.n], [27430138, 500, { n: 2, krw: 27430638 }, 0])
  assert.deepEqual(fixedTable(lines, R, recur, [], ['2026-12'], ar).get('tax'), [{ actual: 0, plan: 500 }])
  // 세금 납기(261216): 납기일에 나감, 납기 지났으면 오늘 체납처럼, 세금 아닌 납기 행(과태료)은 뺌, 비고 「중복 의심」은 dup
  const td = arrearsItems([{ payee: '역삼세무서장', title: '부가가치세 납부', krw: 300, note: '', due: '2026-12-31' }, { payee: '역삼세무서장', title: '부가가치세 납부', krw: 70, note: '10/26 같은 금액, 중복 의심', due: '2026-12-31' }, { payee: '서울특별시', title: '지방소득세(특별징수)', krw: 5, note: '', due: '2026-10-31' }, { payee: '대구광역시', title: '주정차 위반 과태료', krw: 4, note: '', due: '2026-12-31' }], '2026-12-17')
  assert.deepEqual(td.map((x) => [x.date, x.state, x.fixed, x.krw, !!x.dup]), [['2026-12-31', 'taxdue', 'tax', 300, false], ['2026-12-31', 'taxdue', 'tax', 70, true], ['2026-12-17', 'arrears', 'tax', 5, false]])
  const tdo = cashOutlook(td, null, '2026-12-17', 20)
  assert.deepEqual([tdo.days[0].out.tax, tdo.days[14].out.tax, tdo.arrears], [5, 370, { n: 1, krw: 5 }])
  // 지급 DB 행 거르기(261217): 상태 송금 요청, 확인 필요만, 원장 ID나 송금일 있으면 빠짐, 다른 법인 빠짐, 체납은 납기일 무시, 체납 아니면 납기일 있어야 함
  const g = (o) => ({ status: '송금 요청', corp: '코리너스글로벌', title: '부가가치세 납부', ledgerId: '', sent: null, due: '2026-12-31', krw: 10, payee: '역삼세무서장', note: '', ...o })
  const kept = arrearsRows([g({}), g({ status: '확인 필요', krw: 11 }), g({ status: '해당 없음' }), g({ status: '보류' }), g({ status: '송금 완료' }), g({ ledgerId: 'x1' }), g({ sent: '2026-12-01' }), g({ corp: '유니크레인' }), g({ due: null }), g({ krw: 0 }), g({ title: '4대 사회보험료 체납', payee: '국민건강보험', due: '2026-12-31', krw: 12 }), g({ title: '세금 체납', due: null, krw: 13 })])
  assert.deepEqual(kept.map((x) => [x.krw, x.due]), [[10, '2026-12-31'], [11, '2026-12-31'], [12, null], [13, null]])
  // 납기일 경계: 당일은 taxdue로 오늘, 하루 전은 체납처럼 오늘. 기준점 날짜가 오늘이어도 당일 납기는 선에 들어감
  const bd = arrearsItems([{ payee: '역삼세무서장', title: '부가가치세', krw: 100, note: '', due: '2026-12-17' }, { payee: '역삼세무서장', title: '부가가치세', krw: 1, note: '', due: '2026-12-16' }], '2026-12-17')
  assert.deepEqual(bd.map((x) => [x.date, x.state]), [['2026-12-17', 'taxdue'], ['2026-12-17', 'arrears']])
  const bo = cashOutlook(bd, { krw: 1000, at: '2026-12-17', accounts: [], missing: [] }, '2026-12-17', 3)
  assert.deepEqual([bo.days[0].out.tax, bo.days[0].plan, bo.arrears], [101, 899, { n: 1, krw: 1 }])
  // 지난달 맞춰 보기: 정기 항목 예상 금액은 운영비 예정에 더함(11월 예정은 8~10월 기준: 나머지 0, 100, 50 → 50 + 노무사 20 + 4층 400 + 라운지 300)
  assert.equal(fixedCheck(lines, R, '2026-11', recur).find((x) => x.cat === 'opex').plan, 770)
  // 고정비 표(261213): 달별 실제(정기 항목 줄은 recur)와 원장 끝 뒤 예정, 개인지출 정산은 앞으로 몫만
  const tb = fixedTable(lines, R, recur, [{ at: '2026-12-01', krw: 7 }], ['2026-11', '2026-12', '2027-01'])
  const nz = (k) => tb.get(k).map((c) => [c.actual, c.plan])
  assert.deepEqual([nz('opex'), nz('card'), nz('recur'), nz('payroll'), nz('expense')], [[[80, 0], [0, 0], [0, 80]], [[9, 0], [0, 0], [0, 0]], [[0, 0], [700, 20], [0, 720]], [[0, 0], [1, 0], [0, 0]], [[0, 0], [0, 0], [0, 7]]])
}

// 개인지출 정산(261213): M월 승인 → M+1월 10일(주말이면 앞 금요일), 급여일마다 합계 한 줄. 수금 전 대기 지급은 지나도 선 밖
{
  assert.equal(expensePayday('2026-11-28'), '2026-12-10')
  assert.equal(expensePayday('2026-12-02'), '2027-01-08') // 1/10 일요일
  const ex = expenseItems([{ at: '2026-11-20', krw: 5 }, { at: '2026-12-01', krw: 7 }, { at: '2026-12-12', krw: 3 }], '2026-12-13', '2027-03-13')
  assert.deepEqual(ex.map((x) => [x.date, x.krw, x.fixed, x.state, x.title]), [['2027-01-08', 10, 'payroll', 'expense', '개인지출 정산(급여일에 함께)']]) // 11월 승인분은 12/10에 이미 나감
  const it = (o) => ({ kind: 'out', title: '', sub: '', code: null, contractId: null, notionId: null, ...o })
  const o = cashOutlook([it({ state: 'late', date: '2026-10-30', krw: 16, collect: true }), it({ state: 'late', date: '2026-12-10', krw: 20 }), ...ex], null, '2026-12-13', 30)
  assert.deepEqual([o.collect, o.lateOut, o.days[0].plan, o.days[26].plan, o.days[26].out.payroll], [{ n: 1, krw: 16 }, { n: 1, krw: 20 }, -20, -30, 10])
}

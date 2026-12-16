// 어드민 역할 게이트 점검: node lib/admin-gate.check.mjs
import assert from 'node:assert/strict'
import { gate, HOME, pinnedTab } from './admin-gate.ts'

const DENY = '/admin/login?denied=1'
const PATHS = ['/admin', '/admin/finance', '/admin/payouts', '/admin/margin', '/admin/reports', '/admin/attendance', '/admin/finance/x', '/admin/financex']

for (const p of PATHS) assert.equal(gate('admin', p), null)

// receivables: 재무 페이지 하나만. 나머지는 전부 미수 탭으로
for (const p of PATHS) assert.equal(gate('receivables', p, true), p === '/admin/finance' ? null : HOME.receivables, p)
assert.equal(gate('receivables', new URL(HOME.receivables, 'http://x').pathname), null) // 보낸 곳이 다시 막히면 무한 리다이렉트

// creator_finance: 같은 방식으로 크리에이터 탭만
for (const p of PATHS) assert.equal(gate('creator_finance', p, true), p === '/admin/finance' ? null : HOME.creator_finance, p)
assert.equal(gate('creator_finance', '/admin/quote'), null) // 견적 계산기(PM 화면, 인혁 261216 결정 5)
for (const r of ['receivables', 'exec']) assert.notEqual(gate(r, '/admin/quote'), null, r) // exec 는 막음(결정 5 확인 17:06)
assert.equal(gate('admin', '/admin/quote'), null)
assert.equal(HOME.creator_finance, '/admin/finance?tab=creators')
assert.equal(gate('creator_finance', new URL(HOME.creator_finance, 'http://x').pathname), null)
assert.equal(pinnedTab('creator_finance'), 'creators')
for (const r of [undefined, '', 'admin', 'exec', 'creator', 'constructor', '__proto__']) assert.equal(pinnedTab(r), null, r)

// exec: 기존 동작 그대로
assert.equal(gate('exec', '/admin/finance'), null)
assert.equal(gate('exec', '/admin/reports'), HOME.exec) // 경영진 보고서 폐지(261126), 옛 주소는 next.config 에서 지표 모니터링으로
assert.equal(gate('exec', '/admin/payouts'), HOME.exec)
assert.equal(gate('exec', '/admin/margin'), HOME.exec) // 마진 시뮬레이터는 어드민만(item 121, 인건비 입력)
assert.equal(gate('exec', '/admin'), HOME.exec)
assert.equal(gate('exec', '/admin/attendance'), HOME.exec)
assert.equal(gate('exec', '/admin/attendance', true), null)

// 근태 정정 server action(app/admin/attendance/actions.ts)도 편집자 확인 뒤 gate(role, '/admin/attendance', true)로 역할을 다시 봄
assert.equal(gate('admin', '/admin/attendance', true), null)
assert.equal(gate('exec', '/admin/attendance', true), null)
for (const r of ['receivables', 'creator_finance', undefined]) assert.notEqual(gate(r, '/admin/attendance', true), null)

// 모르는 역할, 미설정, 객체 기본 속성 이름은 전부 거부
for (const r of [undefined, '', 'creator', 'constructor', 'toString', 'Admin']) for (const p of PATHS) assert.equal(gate(r, p, true), DENY, `${r} ${p}`)
for (const r of ['constructor', 'toString', '__proto__']) assert.equal(Object.hasOwn(HOME, r), false)

console.log('admin-gate ok')

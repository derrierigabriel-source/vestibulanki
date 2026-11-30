import { test } from 'node:test'
import assert from 'node:assert/strict'
import { buildDaysMigrationPlan } from '../../src/gamification/migration.js'

const ts = (iso) => ({ toDate: () => new Date(iso) })
const cards = (correct, wrong) => [
  ...Array.from({ length: correct }, () => ({ result: 'correct' })),
  ...Array.from({ length: wrong }, () => ({ result: 'wrong' })),
]

const sessions = [
  // 21/11 às 23:30 em Brasília (02:30 UTC do dia 22) → conta no dia 21
  { date: ts('2026-11-22T02:30:00Z'), cards: cards(15, 5) },
  { date: ts('2026-11-20T15:00:00Z'), cards: cards(3, 1) },
  { date: ts('2026-11-19T15:00:00Z'), cards: cards(1, 0) },
  { date: ts('2026-11-10T15:00:00Z'), cards: cards(2, 0) },
  // Sessão nova (gv) já contabilizada ao vivo: deve ser ignorada
  { date: ts('2026-11-21T15:00:00Z'), cards: cards(50, 0), gv: 1, status: 'completed' },
  // Sessão sem data (inválida): ignorada
  { cards: cards(9, 9) },
]
const simulations = [
  { date: ts('2026-11-15T15:00:00Z') },
  { date: ts('2026-11-21T16:00:00Z'), gv: 1 },
]

test('agrega por dia em America/Sao_Paulo e ignora registros já contabilizados', () => {
  const plan = buildDaysMigrationPlan({ sessions, simulations, existingDays: {} })
  const byDay = Object.fromEntries(plan.dayWrites.map((w) => [w.dayKey, w]))

  assert.deepEqual(Object.keys(byDay).sort(), ['2026-11-10', '2026-11-15', '2026-11-19', '2026-11-20', '2026-11-21'])
  assert.deepEqual(byDay['2026-11-21'].legacy, { cards: 20, correct: 15, sessions: 1, simulations: 0 })
  assert.equal(byDay['2026-11-21'].goalMet, true) // 20 cards ≥ meta antiga (20)
  assert.equal(byDay['2026-11-20'].goalMet, false)
  assert.deepEqual(byDay['2026-11-15'].legacy, { cards: 0, correct: 0, sessions: 0, simulations: 1 })
  assert.equal(plan.legacyItems, 5) // 4 sessões antigas válidas + 1 simulado antigo
  assert.equal(plan.lastStudyAt.toISOString(), '2026-11-22T02:30:00.000Z')
})

test('calcula streak atual e recorde a partir do histórico', () => {
  const plan = buildDaysMigrationPlan({ sessions, simulations, existingDays: {} })
  assert.deepEqual(plan.streak, { current: 3, best: 3, lastDay: '2026-11-21' })
})

test('reexecutar com o resultado já gravado não gera novas escritas (idempotente)', () => {
  const first = buildDaysMigrationPlan({ sessions, simulations, existingDays: {} })
  const existingDays = Object.fromEntries(
    first.dayWrites.map(({ dayKey, legacy, goal, goalMet }) => [dayKey, { legacy, goal, goalMet }]),
  )
  const second = buildDaysMigrationPlan({ sessions, simulations, existingDays })
  assert.equal(second.dayWrites.length, 0)
  assert.deepEqual(second.streak, first.streak)
})

test('preserva contadores ao vivo existentes e soma ao legado para a meta', () => {
  const existingDays = { '2026-11-20': { cards: 18, correct: 10, goal: 20, goalMet: false } }
  const plan = buildDaysMigrationPlan({ sessions, simulations, existingDays })
  const w = plan.dayWrites.find((d) => d.dayKey === '2026-11-20')
  assert.deepEqual(w.legacy, { cards: 4, correct: 3, sessions: 1, simulations: 0 })
  assert.equal(w.goal, 20)
  assert.equal(w.goalMet, true) // 18 ao vivo + 4 legado ≥ 20
})

test('dia ao vivo com sessão concluída entra no streak', () => {
  const existingDays = { '2026-11-22': { cards: 3, sessions: 1 } }
  const plan = buildDaysMigrationPlan({ sessions, simulations, existingDays })
  assert.deepEqual(plan.streak, { current: 4, best: 4, lastDay: '2026-11-22' })
})

test('dia só com cards soltos ou sessão parcial não conta para o streak', () => {
  const existingDays = { '2026-11-22': { cards: 3, partialSessions: 1 } }
  const plan = buildDaysMigrationPlan({ sessions, simulations, existingDays })
  assert.deepEqual(plan.streak, { current: 3, best: 3, lastDay: '2026-11-21' })
})

test('usuário sem histórico', () => {
  const plan = buildDaysMigrationPlan({})
  assert.deepEqual(plan.dayWrites, [])
  assert.deepEqual(plan.streak, { current: 0, best: 0, lastDay: null })
  assert.equal(plan.lastStudyAt, null)
})

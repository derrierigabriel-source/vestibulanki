import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  dayTotals, isStudyDay, isStreakDay, resolveGoalMet, normalizeDailyGoal, goalProgress, aggregateLegacy,
  DEFAULT_DAILY_GOAL, MAX_DAILY_GOAL,
} from '../../src/gamification/days.js'

test('dayTotals soma contadores ao vivo e legado', () => {
  const day = { cards: 5, correct: 3, sessions: 1, legacy: { cards: 10, correct: 7, sessions: 2, simulations: 1 } }
  assert.deepEqual(dayTotals(day), { cards: 15, correct: 10, sessions: 3, partialSessions: 0, simulations: 1 })
  assert.deepEqual(dayTotals(null), { cards: 0, correct: 0, sessions: 0, partialSessions: 0, simulations: 0 })
})

test('isStudyDay considera cards, sessões parciais e simulados', () => {
  assert.equal(isStudyDay({ cards: 1 }), true)
  assert.equal(isStudyDay({ partialSessions: 1 }), true)
  assert.equal(isStudyDay({ legacy: { simulations: 1 } }), true)
  assert.equal(isStudyDay({}), false)
})

test('meta batida permanece verdadeira mesmo se a meta aumentar depois', () => {
  assert.equal(resolveGoalMet({ cards: 20 }, 20), true)
  assert.equal(resolveGoalMet({ cards: 19 }, 20), false)
  assert.equal(resolveGoalMet({ cards: 20, goalMet: true }, 50), true)
})

test('normalizeDailyGoal limita valores', () => {
  assert.equal(normalizeDailyGoal('abc'), DEFAULT_DAILY_GOAL)
  assert.equal(normalizeDailyGoal(0), 1)
  assert.equal(normalizeDailyGoal(9999), MAX_DAILY_GOAL)
  assert.equal(normalizeDailyGoal(12.6), 13)
  assert.equal(goalProgress(30, 20), 100)
  assert.equal(goalProgress(5, 20), 25)
})

test('aggregateLegacy agrupa sessões e simulados por dia', () => {
  const agg = aggregateLegacy([
    { dayKey: '2026-01-01', kind: 'session', cards: 10, correct: 6 },
    { dayKey: '2026-01-01', kind: 'session', cards: 5, correct: 9 }, // correct limitado a cards
    { dayKey: '2026-01-01', kind: 'simulation' },
    { dayKey: '2026-01-02', kind: 'simulation' },
    { dayKey: null, kind: 'session', cards: 3 },
  ])
  assert.deepEqual(agg.get('2026-01-01'), { cards: 15, correct: 11, sessions: 2, simulations: 1 })
  assert.deepEqual(agg.get('2026-01-02'), { cards: 0, correct: 0, sessions: 0, simulations: 1 })
  assert.equal(agg.size, 2)
})

test('isStreakDay exige tarefa concluída (sessão completa ou simulado)', () => {
  assert.equal(isStreakDay({ sessions: 1 }), true)
  assert.equal(isStreakDay({ simulations: 1 }), true)
  assert.equal(isStreakDay({ legacy: { sessions: 1 } }), true)
  assert.equal(isStreakDay({ cards: 30 }), false)
  assert.equal(isStreakDay({ cards: 5, partialSessions: 2 }), false)
})

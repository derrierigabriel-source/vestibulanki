import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  applyStudyDay, effectiveStreak, computeStreakFromDays, normalizeStreak, EMPTY_STREAK,
} from '../../src/gamification/streak.js'

test('primeiro dia de estudo inicia a sequência', () => {
  assert.deepEqual(applyStudyDay(EMPTY_STREAK, '2026-11-20'), { current: 1, best: 1, lastDay: '2026-11-20' })
})

test('estudar de novo no mesmo dia não altera o streak (sem duplicação)', () => {
  const s = { current: 3, best: 5, lastDay: '2026-11-20' }
  assert.deepEqual(applyStudyDay(s, '2026-11-20'), s)
})

test('dia seguinte incrementa e atualiza o recorde', () => {
  assert.deepEqual(
    applyStudyDay({ current: 5, best: 5, lastDay: '2026-11-20' }, '2026-11-21'),
    { current: 6, best: 6, lastDay: '2026-11-21' },
  )
})

test('lacuna reinicia em 1 mas preserva o recorde', () => {
  assert.deepEqual(
    applyStudyDay({ current: 4, best: 9, lastDay: '2026-11-18' }, '2026-11-21'),
    { current: 1, best: 9, lastDay: '2026-11-21' },
  )
})

test('gravação atrasada de um dia anterior é ignorada', () => {
  const s = { current: 2, best: 2, lastDay: '2026-11-21' }
  assert.deepEqual(applyStudyDay(s, '2026-11-19'), s)
})

test('effectiveStreak mantém a sequência até o fim do dia seguinte', () => {
  const s = { current: 7, best: 7, lastDay: '2026-11-20' }
  assert.equal(effectiveStreak(s, '2026-11-20'), 7)
  assert.equal(effectiveStreak(s, '2026-11-21'), 7)
  assert.equal(effectiveStreak(s, '2026-11-22'), 0)
  assert.equal(effectiveStreak(EMPTY_STREAK, '2026-11-22'), 0)
})

test('computeStreakFromDays calcula sequência final e recorde, ignorando duplicados', () => {
  const days = ['2026-01-05', '2026-01-01', '2026-01-02', '2026-01-03', '2026-01-03', '2026-01-06', 'x']
  assert.deepEqual(computeStreakFromDays(days), { current: 2, best: 3, lastDay: '2026-01-06' })
  assert.deepEqual(computeStreakFromDays([]), EMPTY_STREAK)
})

test('computeStreakFromDays é idempotente', () => {
  const days = ['2026-03-01', '2026-03-02']
  assert.deepEqual(computeStreakFromDays(days), computeStreakFromDays([...days, ...days]))
})

test('normalizeStreak corrige valores inválidos', () => {
  assert.deepEqual(normalizeStreak({ current: -1, best: 'a', lastDay: 'ontem' }), EMPTY_STREAK)
  assert.deepEqual(normalizeStreak({ current: 4, best: 2, lastDay: '2026-01-01' }), { current: 4, best: 4, lastDay: '2026-01-01' })
})

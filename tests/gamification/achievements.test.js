import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  ACHIEVEMENTS, ACHIEVEMENTS_BY_ID, RARITIES, CATEGORIES, computeMetrics, achievementProgress,
  eligibleAchievements, isPerfectSession, isSimulationAce, achievementXp,
} from '../../src/gamification/achievements.js'

test('catálogo válido: IDs únicos e no formato aceito pelas regras', () => {
  const ids = ACHIEVEMENTS.map((a) => a.id)
  assert.equal(new Set(ids).size, ids.length)
  for (const a of ACHIEVEMENTS) {
    assert.match(a.id, /^[a-z0-9_]{2,40}$/)
    assert.ok(RARITIES[a.rarity], `raridade inválida em ${a.id}`)
    assert.ok(CATEGORIES[a.category], `categoria inválida em ${a.id}`)
    assert.ok([10, 25, 50, 100].includes(achievementXp(a)))
    if (!a.special) assert.ok(a.metric && a.threshold > 0, `métrica ausente em ${a.id}`)
  }
})

test('métricas somam dias (ao vivo + legado), metas, streak e nível', () => {
  const days = {
    '2026-11-24': { legacy: { cards: 10, correct: 8, sessions: 1 }, goalMet: true },
    '2026-11-25': { cards: 20, correct: 19, sessions: 2, partialSessions: 1, simulations: 1, goalMet: true },
    '2026-11-26': { cards: 2, correct: 1, partialSessions: 1 },
  }
  const m = computeMetrics(days, { streak: { current: 2, best: 5, lastDay: '2026-11-25' }, xp: 107 })
  assert.deepEqual(m, { cards: 32, correct: 28, sessions: 3, simulations: 1, studyDays: 3, goalsMet: 2, bestStreak: 5, xp: 107, level: 2 })
  // Progresso da conquista de nível 3 medido em XP: 107 / 300
  assert.equal(achievementProgress(ACHIEVEMENTS_BY_ID.level_3, m).pct, 36)
})

test('elegíveis: só métricas atingidas e ainda não desbloqueadas', () => {
  const metrics = { cards: 30, correct: 28, sessions: 2, simulations: 1, studyDays: 1, goalsMet: 1, bestStreak: 1, level: 2 }
  const ids = eligibleAchievements(metrics, ['sessions_1']).map((a) => a.id).sort()
  assert.deepEqual(ids, ['cards_10', 'goal_1', 'sim_1'])
})

test('progresso por conquista', () => {
  const a = ACHIEVEMENTS_BY_ID.cards_100
  assert.deepEqual(achievementProgress(a, { cards: 30 }), { current: 30, target: 100, pct: 30, done: false })
  assert.equal(achievementProgress(a, { cards: 300 }).current, 100)
  assert.equal(achievementProgress(ACHIEVEMENTS_BY_ID.perfect_session, {}).done, false)
  assert.equal(achievementProgress(a, {}, true).pct, 100)
})

test('condições especiais', () => {
  const ok = Array.from({ length: 10 }, () => ({ result: 'correct' }))
  assert.equal(isPerfectSession({ status: 'completed', cards: ok }), true)
  assert.equal(isPerfectSession({ status: 'partial', cards: ok }), false)
  assert.equal(isPerfectSession({ status: 'completed', cards: ok.slice(0, 9) }), false)
  assert.equal(isPerfectSession({ status: 'completed', cards: [...ok, { result: 'wrong' }] }), false)

  const ans = (c, w, b) => [
    ...Array.from({ length: c }, () => ({ correct: true })),
    ...Array.from({ length: w }, () => ({ correct: false })),
    ...Array.from({ length: b }, () => ({ blank: true })),
  ]
  assert.equal(isSimulationAce(ans(8, 2, 0)), true)
  assert.equal(isSimulationAce(ans(8, 0, 2)), true)
  assert.equal(isSimulationAce(ans(7, 3, 0)), false)
  assert.equal(isSimulationAce(ans(6, 0, 0)), false) // menos de 10 questões
})

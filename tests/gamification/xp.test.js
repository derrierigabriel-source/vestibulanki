import { test } from 'node:test'
import assert from 'node:assert/strict'
import { XP, cardXp, sessionBonusXp, simulationXp, applyDailyCap } from '../../src/gamification/xpRules.js'
import { xpForLevel, levelFromXp, levelProgress, levelTitle, nextTitle, isTitleUnlock } from '../../src/gamification/levels.js'
import { buildXpMigrationPlan } from '../../src/gamification/xpMigration.js'

test('XP por card: 1 por revisar, +1 por acertar', () => {
  assert.equal(cardXp(true), 2)
  assert.equal(cardXp(false), 1)
})

test('bônus de sessão exige conclusão e 5+ cards', () => {
  assert.equal(sessionBonusXp({ completed: true, cardCount: 5, ice: 90 }).total, 10)
  assert.equal(sessionBonusXp({ completed: true, cardCount: 5, ice: 79 }).total, 5)
  assert.equal(sessionBonusXp({ completed: true, cardCount: 4, ice: 100 }).total, 0)
  assert.equal(sessionBonusXp({ completed: false, cardCount: 20, ice: 100 }).total, 0)
})

test('XP de simulado: respondidas, acertos e conclusão', () => {
  const answers = [
    { correct: true }, { correct: true }, { correct: false }, { correct: false }, { correct: true },
    { blank: true }, { blank: true, correct: true },
  ]
  const r = simulationXp(answers)
  assert.equal(r.answered, 5)
  assert.equal(r.correct, 3)
  assert.equal(r.total, 5 + 6 + XP.SIM_COMPLETED)
  assert.equal(simulationXp([{ correct: true }]).completion, 0) // menos de 5 respondidas
  assert.equal(simulationXp(null).total, 0)
})

test('teto diário de 600 XP', () => {
  assert.deepEqual(applyDailyCap(0, [2, 20]).awards, [2, 20])
  assert.deepEqual(applyDailyCap(590, [2, 20]).awards, [2, 8])
  assert.deepEqual(applyDailyCap(600, [2]).awards, [0])
  assert.equal(applyDailyCap(599, [5, 5]).total, 1)
})

test('curva de níveis', () => {
  assert.equal(xpForLevel(1), 0)
  assert.equal(xpForLevel(2), 100)
  assert.equal(xpForLevel(5), 1000)
  assert.equal(xpForLevel(10), 4500)
  assert.equal(levelFromXp(0), 1)
  assert.equal(levelFromXp(99), 1)
  assert.equal(levelFromXp(100), 2)
  assert.equal(levelFromXp(299), 2)
  assert.equal(levelFromXp(300), 3)
  assert.equal(levelFromXp(4500), 10)
  for (let l = 1; l < 60; l++) {
    assert.equal(levelFromXp(xpForLevel(l)), l)
    assert.equal(levelFromXp(xpForLevel(l + 1) - 1), l)
  }
  assert.deepEqual(levelProgress(150), { level: 2, total: 150, current: 50, needed: 200, toNext: 150, pct: 25 })
  assert.equal(levelTitle(1), 'Calouro')
  assert.equal(levelTitle(5), 'Dedicado')
})

const ts = (iso) => ({ toDate: () => new Date(iso) })
const cards = (c, w) => [
  ...Array.from({ length: c }, () => ({ result: 'correct' })),
  ...Array.from({ length: w }, () => ({ result: 'wrong' })),
]

test('migração de XP aplica critérios reais e ignora atividades da Fase 2', () => {
  const plan = buildXpMigrationPlan({
    sessions: [
      { date: ts('2026-11-20T15:00:00Z'), cards: cards(4, 1), ice: 90 },            // antiga concluída: 9 + 10
      { dayKey: '2026-11-25', gv: 1, status: 'partial', cards: cards(1, 1), ice: 60 }, // parcial: 3, sem bônus
      { dayKey: '2026-11-25', gv: 1, status: 'completed', cards: cards(7, 1), ice: 100 }, // 15 + 10
      { dayKey: '2026-11-25', gv: 2, status: 'completed', cards: cards(50, 0), ice: 100 }, // Fase 2: ignorada
    ],
    simulations: [
      { date: ts('2026-11-21T15:00:00Z'), answers: [{ correct: true }, { correct: false }] }, // 2 + 2
    ],
    days: {
      '2026-11-25': { goalMet: true },
      '2026-11-20': { goalMet: false },
    },
  })
  assert.deepEqual(plan.breakdown, { cards: 27, sessions: 20, simulations: 4, goals: 20, days: 3, capped: 0 })
  assert.equal(plan.total, 71)
})

test('migração de XP respeita o teto diário', () => {
  const plan = buildXpMigrationPlan({
    sessions: [{ dayKey: '2026-11-25', gv: 1, status: 'completed', cards: cards(400, 0), ice: 100 }],
    days: { '2026-11-25': { goalMet: true } },
  })
  assert.equal(plan.total, 600)
  assert.equal(plan.breakdown.capped, 800 + 10 + 20 - 600)
})

test('títulos: desbloqueio e próximo título', () => {
  assert.equal(isTitleUnlock(2), false) // nível 2 continua Calouro
  assert.equal(isTitleUnlock(3), true)  // nível 3 vira Estudante
  assert.deepEqual(nextTitle(2), { level: 3, title: 'Estudante' })
  assert.deepEqual(nextTitle(3), { level: 5, title: 'Dedicado' })
  assert.equal(nextTitle(40), null)
})

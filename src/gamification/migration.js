// Plano da migração histórica v1 (dias estudados + streak). Módulo puro.
//
// Garantias:
//   - Só considera sessões/simulados antigos (sem o campo `gv`). Os novos já são
//     contabilizados ao vivo e não podem ser contados de novo.
//   - Datas interpretadas em America/Sao_Paulo.
//   - Grava apenas valores absolutos em `legacy` → rodar de novo produz o mesmo resultado.
//   - Não altera sessões nem simulados originais (só os lê).
//   - Meta dos dias antigos avaliada pelo critério real da época (20 cards, fixo no app).

import { toDate, toDayKey } from './time.js'
import { computeStreakFromDays } from './streak.js'
import {
  aggregateLegacy, dayTotals, isStreakDay, LEGACY_DAILY_GOAL, normalizeDailyGoal,
} from './days.js'

export const DAYS_MIGRATION_KEY = 'days_v1'

const isLegacy = (item) => item && item.gv == null

function sameLegacy(a, b) {
  if (!a || !b) return false
  return ['cards', 'correct', 'sessions', 'simulations'].every((k) => (a[k] || 0) === (b[k] || 0))
}

/**
 * @param {{ sessions: object[], simulations: object[], existingDays: Record<string, object> }} input
 * @returns {{ dayWrites: {dayKey, legacy, goal, goalMet}[], streak, lastStudyAt: Date|null, legacyItems: number }}
 */
export function buildDaysMigrationPlan({ sessions = [], simulations = [], existingDays = {} }) {
  const items = []
  let lastStudyAt = null

  const track = (date) => {
    if (date && (!lastStudyAt || date > lastStudyAt)) lastStudyAt = date
  }

  for (const s of sessions) {
    if (!isLegacy(s)) continue
    const date = toDate(s.date)
    const dayKey = toDayKey(date)
    if (!dayKey) continue
    const cards = Array.isArray(s.cards) ? s.cards : []
    items.push({
      dayKey,
      kind: 'session',
      cards: cards.length,
      correct: cards.filter((c) => c?.result === 'correct').length,
    })
    track(date)
  }

  for (const sim of simulations) {
    if (!isLegacy(sim)) continue
    const date = toDate(sim.date)
    const dayKey = toDayKey(date)
    if (!dayKey) continue
    items.push({ dayKey, kind: 'simulation' })
    track(date)
  }

  const legacyByDay = aggregateLegacy(items)
  const dayWrites = []
  const merged = { ...existingDays }

  for (const [dayKey, legacy] of [...legacyByDay.entries()].sort(([a], [b]) => a.localeCompare(b))) {
    const existing = existingDays[dayKey] || null
    const after = { ...(existing || {}), legacy }
    const goal = existing?.goal != null ? normalizeDailyGoal(existing.goal) : LEGACY_DAILY_GOAL
    const goalMet = existing?.goalMet === true || dayTotals(after).cards >= goal
    merged[dayKey] = { ...after, goal, goalMet }

    const unchanged =
      existing && sameLegacy(existing.legacy, legacy) && existing.goal === goal && existing.goalMet === goalMet
    if (!unchanged) dayWrites.push({ dayKey, legacy, goal, goalMet })
  }

  // Sessões antigas só eram salvas ao final, então todas contam como tarefa concluída.
  const streakDays = Object.entries(merged)
    .filter(([, day]) => isStreakDay(day))
    .map(([dayKey]) => dayKey)

  return {
    dayWrites,
    streak: computeStreakFromDays(streakDays),
    lastStudyAt,
    legacyItems: items.length,
  }
}

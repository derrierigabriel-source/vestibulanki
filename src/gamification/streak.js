// Regras de streak (dias consecutivos de estudo). Módulo puro.
// Formato persistido em users/{uid}/gamification/state:
//   streak: { current, best, lastDay }
// `current` é a sequência que termina em `lastDay`. Se o último dia estudado
// ficou para trás (antes de ontem), a sequência exibida é 0 (ver effectiveStreak).

import { diffDays, isDayKey } from './time.js'

export const EMPTY_STREAK = Object.freeze({ current: 0, best: 0, lastDay: null })

export function normalizeStreak(streak) {
  const current = Number.isInteger(streak?.current) && streak.current > 0 ? streak.current : 0
  const best = Number.isInteger(streak?.best) && streak.best > 0 ? streak.best : 0
  const lastDay = isDayKey(streak?.lastDay) ? streak.lastDay : null
  return { current, best: Math.max(best, current), lastDay }
}

/**
 * Aplica um dia de estudo ao streak.
 * - mesmo dia: nada muda
 * - dia seguinte ao último: +1
 * - lacuna: recomeça em 1
 * - dia anterior ao último (gravação atrasada): ignorado
 */
export function applyStudyDay(streak, dayKey) {
  const s = normalizeStreak(streak)
  if (!isDayKey(dayKey)) return s
  if (!s.lastDay) return { current: 1, best: Math.max(s.best, 1), lastDay: dayKey }

  const gap = diffDays(s.lastDay, dayKey)
  if (gap <= 0) return s
  const current = gap === 1 ? s.current + 1 : 1
  return { current, best: Math.max(s.best, current), lastDay: dayKey }
}

/** Streak exibido hoje: mantém a sequência se o último estudo foi hoje ou ontem. */
export function effectiveStreak(streak, todayKey) {
  const s = normalizeStreak(streak)
  if (!s.lastDay || !isDayKey(todayKey)) return 0
  const gap = diffDays(s.lastDay, todayKey)
  return gap === 0 || gap === 1 ? s.current : 0
}

export function studiedOn(streak, dayKey) {
  return normalizeStreak(streak).lastDay === dayKey
}

/**
 * Recalcula o streak completo a partir de uma lista de dias estudados.
 * Usado na migração histórica (resultado absoluto → idempotente).
 */
export function computeStreakFromDays(dayKeys) {
  const days = [...new Set((dayKeys || []).filter(isDayKey))].sort()
  if (days.length === 0) return { ...EMPTY_STREAK }

  let best = 1
  let run = 1
  for (let i = 1; i < days.length; i++) {
    run = diffDays(days[i - 1], days[i]) === 1 ? run + 1 : 1
    if (run > best) best = run
  }
  return { current: run, best, lastDay: days[days.length - 1] }
}

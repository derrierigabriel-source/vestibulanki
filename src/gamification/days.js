// Registro diário de estudo (users/{uid}/days/{YYYY-MM-DD}). Módulo puro.
//
// Cada documento separa:
//   - contadores ao vivo (cards, correct, sessions, partialSessions, simulations),
//     incrementados pelo app a cada atividade a partir da Fase 1;
//   - `legacy`: valores absolutos calculados pela migração a partir das sessões
//     e simulados antigos. Como são absolutos, rodar a migração de novo não duplica nada.
//
// A leitura sempre usa dayTotals(), que soma as duas origens.

export const DEFAULT_DAILY_GOAL = 20
export const MIN_DAILY_GOAL = 1
export const MAX_DAILY_GOAL = 500
// Antes da Fase 1 a meta era fixa em 20 no app; é o critério real dos dias antigos.
export const LEGACY_DAILY_GOAL = 20
export const DAILY_GOAL_PRESETS = [10, 20, 30, 50, 100]

const COUNTERS = ['cards', 'correct', 'sessions', 'partialSessions', 'simulations']

const int = (v) => (Number.isFinite(v) && v > 0 ? Math.floor(v) : 0)

export function normalizeDailyGoal(value) {
  const n = Math.round(Number(value))
  if (!Number.isFinite(n)) return DEFAULT_DAILY_GOAL
  return Math.min(MAX_DAILY_GOAL, Math.max(MIN_DAILY_GOAL, n))
}

export function emptyTotals() {
  return { cards: 0, correct: 0, sessions: 0, partialSessions: 0, simulations: 0 }
}

/** Soma contadores ao vivo + legado de um documento de dia (ou null). */
export function dayTotals(day) {
  const totals = emptyTotals()
  if (!day) return totals
  const legacy = day.legacy || {}
  for (const key of COUNTERS) totals[key] = int(day[key]) + int(legacy[key])
  return totals
}

export function isStudyDay(day) {
  const t = dayTotals(day)
  return t.cards > 0 || t.sessions > 0 || t.partialSessions > 0 || t.simulations > 0
}

/**
 * Dia que conta para o streak: precisa ter uma tarefa concluída:
 * uma sessão de estudo até o fim ou um simulado entregue.
 * Cards soltos e sessões abandonadas contam para a meta, mas não para o streak.
 */
export function isStreakDay(day) {
  const t = dayTotals(day)
  return t.sessions > 0 || t.simulations > 0
}

/** Meta batida: uma vez verdadeira, permanece verdadeira naquele dia. */
export function resolveGoalMet(day, goal) {
  if (day?.goalMet === true) return true
  return dayTotals(day).cards >= normalizeDailyGoal(goal)
}

export function goalProgress(cards, goal) {
  const g = normalizeDailyGoal(goal)
  return Math.min(100, Math.round((int(cards) / g) * 100))
}

/**
 * Agrega sessões e simulados antigos por dia (chave já calculada em America/Sao_Paulo).
 * Recebe itens { dayKey, kind: 'session' | 'simulation', cards, correct }.
 */
export function aggregateLegacy(items) {
  const byDay = new Map()
  for (const item of items || []) {
    if (!item?.dayKey) continue
    const agg = byDay.get(item.dayKey) || { cards: 0, correct: 0, sessions: 0, simulations: 0 }
    if (item.kind === 'simulation') {
      agg.simulations += 1
    } else {
      agg.sessions += 1
      agg.cards += int(item.cards)
      agg.correct += Math.min(int(item.correct), int(item.cards))
    }
    byDay.set(item.dayKey, agg)
  }
  return byDay
}

// Plano da migração de XP retroativo (v2). Módulo puro.
//
// Concede XP por atividades anteriores à Fase 2, aplicando os mesmos
// critérios reais do XP ao vivo:
//   - cards: 1 XP + 1 se acertou (dos cards registrados nas sessões)
//   - bônus de sessão: só sessões concluídas com 5+ cards (+5) e ICE ≥ 80 (+5)
//   - simulados: respondidas, acertos e bônus de conclusão (5+ respondidas)
//   - meta diária: +20 em cada dia com meta efetivamente batida
//   - teto diário de 600 XP por dia de calendário (America/Sao_Paulo)
// Considera sessões/simulados antigos (sem `gv`) e os da Fase 1 (`gv: 1`).
// O resultado é concedido num único evento com ID fixo → não pode ser repetido.

import { toDayKey } from './time.js'
import { XP, cardXp, sessionBonusXp, simulationXp, applyDailyCap } from './xpRules.js'

export const XP_MIGRATION_KEY = 'xp_v2'
export const XP_MIGRATION_EVENT_ID = 'migration_xp_v2'

const isPreXp = (item) => item && (item.gv == null || item.gv === 1)
const dayOf = (item) => item.dayKey || toDayKey(item.date)

export function buildXpMigrationPlan({ sessions = [], simulations = [], days = {} }) {
  const byDay = new Map()
  const bucket = (dayKey) => {
    if (!byDay.has(dayKey)) byDay.set(dayKey, { cards: 0, sessions: 0, simulations: 0, goal: 0 })
    return byDay.get(dayKey)
  }

  for (const s of sessions) {
    if (!isPreXp(s)) continue
    const dayKey = dayOf(s)
    if (!dayKey) continue
    const cards = Array.isArray(s.cards) ? s.cards : []
    const b = bucket(dayKey)
    b.cards += cards.reduce((sum, c) => sum + cardXp(c?.result === 'correct'), 0)
    // Sessões antigas (sem status) só eram salvas ao final → concluídas.
    const completed = s.status == null || s.status === 'completed'
    b.sessions += sessionBonusXp({ completed, cardCount: cards.length, ice: Number(s.ice) || 0 }).total
  }

  for (const sim of simulations) {
    if (!isPreXp(sim)) continue
    const dayKey = dayOf(sim)
    if (!dayKey) continue
    bucket(dayKey).simulations += simulationXp(sim.answers).total
  }

  for (const [dayKey, day] of Object.entries(days)) {
    if (day?.goalMet === true) bucket(dayKey).goal += XP.DAILY_GOAL
  }

  const totals = { cards: 0, sessions: 0, simulations: 0, goals: 0, days: 0, capped: 0 }
  for (const b of byDay.values()) {
    const raw = [b.cards, b.sessions, b.simulations, b.goal]
    const { awards } = applyDailyCap(0, raw)
    totals.cards += awards[0]
    totals.sessions += awards[1]
    totals.simulations += awards[2]
    totals.goals += awards[3]
    totals.capped += raw.reduce((s, v) => s + v, 0) - awards.reduce((s, v) => s + v, 0)
    totals.days += 1
  }

  const total = totals.cards + totals.sessions + totals.simulations + totals.goals
  return { total, breakdown: totals }
}

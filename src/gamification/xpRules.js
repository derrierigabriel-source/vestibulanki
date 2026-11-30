// Regras de XP (Fase 2). Módulo puro, mesma fonte de verdade para o app,
// para a migração retroativa e, futuramente, para uma Cloud Function.

export const XP = Object.freeze({
  CARD_REVIEWED: 1,
  CARD_CORRECT_BONUS: 1,
  SESSION_COMPLETED: 5,
  SESSION_HIGH_ICE: 5,
  SESSION_MIN_CARDS: 5,     // bônus de sessão só com 5+ cards (evita farm de sessões de 1 card)
  HIGH_ICE_THRESHOLD: 80,
  SIM_ANSWERED: 1,
  SIM_CORRECT_BONUS: 2,
  SIM_COMPLETED: 10,
  SIM_MIN_ANSWERED: 5,      // bônus de simulado só com 5+ questões respondidas
  DAILY_GOAL: 20,
  DAILY_CAP: 600,
})

// Limites máximos por evento (espelhados nas regras do Firestore).
export const EVENT_CAPS = Object.freeze({
  card: XP.CARD_REVIEWED + XP.CARD_CORRECT_BONUS,
  session: XP.SESSION_COMPLETED + XP.SESSION_HIGH_ICE,
  simulation: XP.DAILY_CAP,
  goal: XP.DAILY_GOAL,
})

export function cardXp(correct) {
  return XP.CARD_REVIEWED + (correct ? XP.CARD_CORRECT_BONUS : 0)
}

/** Bônus de sessão: só para sessões concluídas com cards suficientes. */
export function sessionBonusXp({ completed, cardCount, ice }) {
  if (!completed || cardCount < XP.SESSION_MIN_CARDS) return { completion: 0, highIce: 0, total: 0 }
  const completion = XP.SESSION_COMPLETED
  const highIce = ice >= XP.HIGH_ICE_THRESHOLD ? XP.SESSION_HIGH_ICE : 0
  return { completion, highIce, total: completion + highIce }
}

/** XP de um simulado a partir das respostas ({ correct, blank }). */
export function simulationXp(answers) {
  const list = Array.isArray(answers) ? answers : []
  const answered = list.filter((a) => a && !a.blank).length
  const correct = list.filter((a) => a && !a.blank && a.correct).length
  const answeredXp = answered * XP.SIM_ANSWERED
  const correctXp = correct * XP.SIM_CORRECT_BONUS
  const completion = answered >= XP.SIM_MIN_ANSWERED ? XP.SIM_COMPLETED : 0
  return { answered, correct, answeredXp, correctXp, completion, total: answeredXp + correctXp + completion }
}

/**
 * Aplica o teto diário a uma lista de ganhos, em ordem.
 * @returns {{ awards: {amount:number}[], total:number, remaining:number }}
 */
export function applyDailyCap(dayXpSoFar, amounts) {
  let remaining = Math.max(0, XP.DAILY_CAP - (Number.isFinite(dayXpSoFar) ? dayXpSoFar : 0))
  const awards = amounts.map((amount) => {
    const granted = Math.max(0, Math.min(Math.floor(amount) || 0, remaining))
    remaining -= granted
    return granted
  })
  return { awards, total: awards.reduce((s, a) => s + a, 0), remaining }
}

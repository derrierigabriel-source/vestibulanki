// Persistência da gamificação (Fase 1: Fundação).
//
// Documentos:
//   users/{uid}                        dailyGoal + espelho de streak/lastStudyDate
//   users/{uid}/gamification/state     { schemaVersion, streak, migrations, ... }
//   users/{uid}/days/{YYYY-MM-DD}      contadores do dia (ver src/gamification/days.js)
//
// Toda gravação de atividade é um único writeBatch (tudo ou nada).
// Sessões e simulados usam IDs gerados no cliente e as regras só permitem
// criá-los: tentar registrar a mesma sessão duas vezes falha por inteiro,
// sem incrementar contadores em dobro.

import {
  collection, doc, getDoc, getDocs, onSnapshot, query, where, documentId,
  writeBatch, increment, serverTimestamp, setDoc,
} from 'firebase/firestore'
import { db } from './firebase'
import { toDayKey } from '../gamification/time'
import { applyStudyDay, normalizeStreak } from '../gamification/streak'
import { resolveGoalMet, normalizeDailyGoal } from '../gamification/days'
import { XP, cardXp, sessionBonusXp, simulationXp, applyDailyCap } from '../gamification/xpRules'

// 1 = Fase 1 (streak/meta) · 2 = Fase 2 (XP ao vivo)
export const GAMIFICATION_SCHEMA_VERSION = 2

export const stateRef = (uid) => doc(db, 'users', uid, 'gamification', 'state')
export const dayRef = (uid, dayKey) => doc(db, 'users', uid, 'days', dayKey)
export const userRef = (uid) => doc(db, 'users', uid)
const daysCol = (uid) => collection(db, 'users', uid, 'days')

/** Gera um ID de sessão antes de a sessão começar (usado para idempotência). */
export const newSessionId = (uid) => doc(collection(db, 'users', uid, 'sessions')).id
export const newSimulationId = (uid) => doc(collection(db, 'users', uid, 'simulations')).id

// ─── Leitura ────────────────────────────────────────────────────────────────

export function subscribeState(uid, onData, onError) {
  return onSnapshot(stateRef(uid), (snap) => onData(snap.exists() ? snap.data() : null), onError)
}

export function subscribeUserProfile(uid, onData, onError) {
  return onSnapshot(userRef(uid), (snap) => onData(snap.exists() ? snap.data() : null), onError)
}

export function subscribeDay(uid, dayKey, onData, onError) {
  return onSnapshot(dayRef(uid, dayKey), (snap) => onData(snap.exists() ? snap.data() : null), onError)
}

/** Documentos de dia entre duas chaves (inclusive), como { [dayKey]: data }. */
export async function getDaysRange(uid, fromKey, toKey) {
  const q = query(daysCol(uid), where(documentId(), '>=', fromKey), where(documentId(), '<=', toKey))
  const snap = await getDocs(q)
  const out = {}
  snap.forEach((d) => { out[d.id] = d.data() })
  return out
}

export async function getAllDays(uid) {
  const snap = await getDocs(daysCol(uid))
  const out = {}
  snap.forEach((d) => { out[d.id] = d.data() })
  return out
}

export async function getDay(uid, dayKey) {
  const snap = await getDoc(dayRef(uid, dayKey))
  return snap.exists() ? snap.data() : null
}

// ─── Escrita ────────────────────────────────────────────────────────────────

/**
 * Adiciona ao batch a atualização do dia, do streak e do XP de uma atividade.
 * `ctx` = { streak, day, dailyGoal, xp } com os valores atuais conhecidos pelo app.
 * `xpEvents` = [{ id, type, amount, breakdown }] ganhos desta atividade (antes do teto).
 * Retorna os novos valores calculados (para atualização otimista do estado local).
 *
 * Integridade do XP:
 *   - cada ganho vira um documento users/{uid}/xpEvents/{id} que só pode ser criado
 *     (o mesmo ID nunca é pontuado duas vezes; o batch inteiro falha);
 *   - state.xp só aumenta exatamente a soma dos eventos criados neste batch
 *     (listados em state.lastEvents e conferidos pelas regras);
 *   - o teto diário (600 XP) é aplicado sobre days/{dia}.xp.
 */
function stageActivity(batch, uid, { dayKey, inc, ctx, countsForStreak, xpEvents = [] }) {
  const goal = normalizeDailyGoal(ctx.dailyGoal)
  const prevDay = ctx.day || null

  const nextDay = { ...(prevDay || {}) }
  for (const [key, value] of Object.entries(inc)) nextDay[key] = (prevDay?.[key] || 0) + value
  const prevGoalMet = resolveGoalMet(prevDay, goal)
  const goalMet = resolveGoalMet(nextDay, goal)
  nextDay.goal = goal
  nextDay.goalMet = goalMet

  // Bônus da meta diária: só na transição "não batida → batida" por cards revisados.
  const events = [...xpEvents]
  if (!prevGoalMet && goalMet && inc.cards) {
    events.push({ id: `goal_${dayKey}`, type: 'goal', amount: XP.DAILY_GOAL, breakdown: { goal: XP.DAILY_GOAL } })
  }

  // Teto diário de XP
  const { awards } = applyDailyCap(prevDay?.xp || 0, events.map((e) => e.amount))
  const granted = events
    .map((e, i) => ({ ...e, amount: awards[i] }))
    .filter((e) => e.amount > 0)
  const xpGained = granted.reduce((sum, e) => sum + e.amount, 0)

  for (const e of granted) {
    batch.set(doc(db, 'users', uid, 'xpEvents', e.id), {
      type: e.type,
      amount: e.amount,
      dayKey,
      sourceId: e.sourceId || e.id,
      breakdown: e.breakdown || {},
      createdAt: serverTimestamp(),
    })
  }

  // goalMet só é gravado quando verdadeiro: um contexto local desatualizado
  // nunca consegue "desmarcar" uma meta já batida.
  const dayUpdate = { goal, updatedAt: serverTimestamp() }
  if (goalMet) dayUpdate.goalMet = true
  for (const [key, value] of Object.entries(inc)) dayUpdate[key] = increment(value)
  if (xpGained > 0) {
    dayUpdate.xp = increment(xpGained)
    nextDay.xp = (prevDay?.xp || 0) + xpGained
  }
  batch.set(dayRef(uid, dayKey), dayUpdate, { merge: true })

  // Streak só avança com tarefa concluída (sessão completa ou simulado).
  const prevStreak = normalizeStreak(ctx.streak)
  const nextStreak = countsForStreak ? applyStudyDay(prevStreak, dayKey) : prevStreak
  const streakChanged =
    nextStreak.current !== prevStreak.current ||
    nextStreak.best !== prevStreak.best ||
    nextStreak.lastDay !== prevStreak.lastDay

  if (streakChanged || xpGained > 0) {
    const stateUpdate = { updatedAt: serverTimestamp() }
    if (streakChanged) stateUpdate.streak = nextStreak
    if (xpGained > 0) {
      stateUpdate.xp = increment(xpGained)
      stateUpdate.lastEvents = granted.map((e) => e.id)
    }
    batch.set(stateRef(uid), stateUpdate, { merge: true })
  }
  if (streakChanged) {
    batch.set(userRef(uid), { streak: nextStreak.current, lastStudyDate: serverTimestamp() }, { merge: true })
  }

  return {
    day: nextDay,
    streak: nextStreak,
    xp: (Number(ctx.xp) || 0) + xpGained,
    xpGained,
    xpEvents: granted,
  }
}

/**
 * Um card respondido: conta para a meta diária e rende XP
 * (o streak depende de concluir a tarefa).
 */
export function recordCardAnswer(uid, { correct, sessionId, cardId, ctx, dayKey = toDayKey() }) {
  const batch = writeBatch(db)
  const amount = cardXp(correct)
  const result = stageActivity(batch, uid, {
    dayKey,
    inc: { cards: 1, correct: correct ? 1 : 0 },
    ctx,
    xpEvents: sessionId && cardId
      ? [{
          id: `card_${sessionId}_${cardId}`,
          type: 'card',
          amount,
          sourceId: sessionId,
          breakdown: { reviewed: XP.CARD_REVIEWED, correct: amount - XP.CARD_REVIEWED },
        }]
      : [],
  })
  return { commit: batch.commit(), dayKey, ...result }
}

/**
 * Registra a sessão de estudo (concluída ou parcial) com ID fixo.
 * Os cards já foram contabilizados um a um em recordCardAnswer; aqui a sessão
 * é gravada, contada no dia e, só se concluída, recebe o bônus de conclusão.
 */
export function recordStudySession(uid, { sessionId, status, deckIds, stats, ctx, dayKey = toDayKey() }) {
  if (status !== 'completed' && status !== 'partial') throw new Error(`status inválido: ${status}`)
  const batch = writeBatch(db)
  batch.set(doc(db, 'users', uid, 'sessions', sessionId), {
    deckIds,
    ...stats,
    status,
    dayKey,
    gv: GAMIFICATION_SCHEMA_VERSION,
    date: serverTimestamp(),
  })
  const bonus = sessionBonusXp({
    completed: status === 'completed',
    cardCount: stats.cards?.length || 0,
    ice: stats.ice || 0,
  })
  const result = stageActivity(batch, uid, {
    dayKey,
    inc: status === 'completed' ? { sessions: 1 } : { partialSessions: 1 },
    ctx,
    countsForStreak: status === 'completed',
    xpEvents: bonus.total > 0
      ? [{
          id: `session_${sessionId}`,
          type: 'session',
          amount: bonus.total,
          sourceId: sessionId,
          breakdown: { completion: bonus.completion, highIce: bonus.highIce },
        }]
      : [],
  })
  return { commit: batch.commit(), dayKey, ...result }
}

/** Registra um simulado concluído com ID fixo, conta para o streak e rende XP. */
export function recordSimulation(uid, { simulationId, data, ctx, dayKey = toDayKey() }) {
  const batch = writeBatch(db)
  batch.set(doc(db, 'users', uid, 'simulations', simulationId), {
    ...data,
    dayKey,
    gv: GAMIFICATION_SCHEMA_VERSION,
    date: serverTimestamp(),
  })
  const sim = simulationXp(data.answers)
  const result = stageActivity(batch, uid, {
    dayKey,
    inc: { simulations: 1 },
    ctx,
    countsForStreak: true,
    xpEvents: sim.total > 0
      ? [{
          id: `sim_${simulationId}`,
          type: 'simulation',
          amount: sim.total,
          sourceId: simulationId,
          breakdown: { answered: sim.answeredXp, correct: sim.correctXp, completion: sim.completion },
        }]
      : [],
  })
  return { commit: batch.commit(), dayKey, ...result }
}

/** Atualiza a meta diária. Vale a partir da próxima atividade do dia. */
export function setDailyGoal(uid, goal) {
  const batch = writeBatch(db)
  batch.set(userRef(uid), { dailyGoal: normalizeDailyGoal(goal) }, { merge: true })
  return batch.commit()
}

// ─── Conquistas (Fase 3) ─────────────────────────────────────────────────────

export function subscribeAchievements(uid, onData, onError) {
  return onSnapshot(collection(db, 'users', uid, 'achievements'), (snap) => {
    const out = {}
    snap.forEach((d) => { out[d.id] = d.data() })
    onData(out)
  }, onError)
}

/**
 * Desbloqueia uma conquista num único batch:
 *   achievements/{id} (só criação) + xpEvents/ach_{id} (só criação) + state.xp.
 * O XP de conquistas não entra no teto diário (é limitado pelo catálogo).
 */
export function unlockAchievement(uid, { achievement, xpReward, ctx, dayKey = toDayKey() }) {
  const batch = writeBatch(db)
  const eventId = `ach_${achievement.id}`
  batch.set(doc(db, 'users', uid, 'achievements', achievement.id), {
    unlockedAt: serverTimestamp(),
    xpReward,
    rarity: achievement.rarity,
    category: achievement.category,
  })
  batch.set(doc(db, 'users', uid, 'xpEvents', eventId), {
    type: 'achievement',
    amount: xpReward,
    dayKey,
    sourceId: achievement.id,
    breakdown: { achievement: xpReward },
    createdAt: serverTimestamp(),
  })
  batch.set(stateRef(uid), { xp: increment(xpReward), lastEvents: [eventId], updatedAt: serverTimestamp() }, { merge: true })
  return { commit: batch.commit(), xp: (Number(ctx?.xp) || 0) + xpReward }
}

/** Marca uma migração/varredura como concluída no estado. */
export function markMigrationDone(uid, key) {
  return setDoc(stateRef(uid), { migrations: { [key]: 'done' }, updatedAt: serverTimestamp() }, { merge: true })
}

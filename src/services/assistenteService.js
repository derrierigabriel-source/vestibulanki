import { auth } from './firebase'
import { getDecks } from './deckService'
import { getCards } from './cardService'
import { getSessions, getSimulations } from './statsService'
import { getDoc, getDocs, collection } from 'firebase/firestore'
import { db } from './firebase'
import { stateRef, userRef } from './gamificationService'
import { levelProgress, levelTitle, nextTitle } from '../gamification/levels'
import { effectiveStreak, normalizeStreak } from '../gamification/streak'
import { toDayKey } from '../gamification/time'
import { normalizeDailyGoal } from '../gamification/days'
import { ACHIEVEMENTS, ACHIEVEMENTS_BY_ID } from '../gamification/achievements'
import { getExam } from '../vestibular/exams'

// Local (npm run dev): servidor em localhost:8000. Publicado: endereço do Render em .env.production.
const URL_ASSISTENTE = (import.meta.env.VITE_ASSISTENTE_URL || 'http://localhost:8000').replace(/\/$/, '')

/**
 * No plano gratuito do Render o servidor "dorme" após 15 min sem uso e leva ~1 min para acordar.
 * Chamamos /saude assim que a página abre, para ele ir ligando enquanto o aluno lê/digita.
 */
export async function acordarAssistente() {
  try {
    const res = await fetch(`${URL_ASSISTENTE}/saude`)
    return res.ok
  } catch {
    return false
  }
}

const iso = (v) => {
  if (!v) return null
  const d = v.toDate ? v.toDate() : new Date(v)
  return Number.isNaN(d.getTime()) ? null : d.toISOString()
}

/**
 * Lê os dados de estudo do aluno no Firestore e monta o JSON que o assistente usa.
 * Minimização de dados (LGPD): não envia nome, e-mail nem foto. Envia o conteúdo dos cards
 * (frente, verso, alternativas) para o assistente poder listar e explicar os cards.
 */
async function lerGamificacao(uid) {
  try {
    const [estado, perfil, conquistas] = await Promise.all([
      getDoc(stateRef(uid)),
      getDoc(userRef(uid)),
      getDocs(collection(db, 'users', uid, 'achievements')),
    ])
    const st = estado.exists() ? estado.data() : {}
    const xp = Number(st.xp) || 0
    const prog = levelProgress(xp)
    const streak = normalizeStreak(st.streak)
    const prox = nextTitle(prog.level)
    return {
      xp,
      nivel: prog.level,
      titulo: levelTitle(prog.level),
      xpParaProximoNivel: prog.toNext,
      proximoTitulo: prox ? `${prox.title} (nível ${prox.level})` : null,
      sequenciaAtual: effectiveStreak(streak, toDayKey()),
      melhorSequencia: streak.best,
      metaDiaria: normalizeDailyGoal(perfil.exists() ? perfil.data().dailyGoal : undefined),
      conquistas: conquistas.docs.map((d) => ACHIEVEMENTS_BY_ID[d.id]?.title || d.id),
      totalConquistas: ACHIEVEMENTS.length,
    }
  } catch (e) {
    console.warn('Gamificação indisponível para o assistente', e)
    return null
  }
}

export async function montarDadosDoAluno(uid) {
  const [decks, sessions, simulations, gamificacao] = await Promise.all([
    getDecks(uid),
    getSessions(uid, 60),
    getSimulations(uid),
    lerGamificacao(uid),
  ])
  const decksComCards = await Promise.all(
    decks.map(async (d) => {
      const cards = await getCards(uid, d.id)
      return {
        id: d.id,
        name: d.name,
        category: d.category,
        cards: cards.map((c) => ({
          id: c.id,
          front: c.front,
          back: c.back,
          options: c.type === 'multiple' ? c.options : undefined,
          correctOption: c.type === 'multiple' ? c.correctOption : undefined,
          difficulty: c.difficulty,
          type: c.type,
          queue: c.queue,
          nextReview: iso(c.nextReview),
          iceScore: c.iceScore,
          correctRate: c.correctRate,
          history: (c.history || []).map((h) => ({
            result: h.result, perceived: h.perceived, points: h.points, date: iso(h.date),
          })),
        })),
      }
    })
  )
  return {
    agora: new Date().toISOString(),
    gamificacao,
    decks: decksComCards,
    sessions: sessions.map((s) => ({
      date: iso(s.date),
      deckIds: s.deckIds,
      duration: s.duration,
      totalPoints: s.totalPoints,
      maxPoints: s.maxPoints,
      ice: s.ice,
      cards: (s.cards || []).map(({ cardId, result, perceived, points }) => ({ cardId, result, perceived, points })),
    })),
    simulations: simulations.map((s) => ({
      date: iso(s.date),
      score: s.score,
      maxScore: s.maxScore,
      duration: s.duration,
      scoreByDeck: s.scoreByDeck,
      scoreByExam: Object.fromEntries(
        Object.entries(s.scoreByExam || {}).map(([id, v]) => [getExam(id).name, v])
      ),
      answers: (s.answers || []).map(({ cardId, correct, blank }) => ({ cardId, correct, blank })),
    })),
  }
}

export async function perguntarAoAssistente({ pergunta, dados, historico }) {
  const token = await auth.currentUser?.getIdToken()
  let res
  try {
    res = await fetch(`${URL_ASSISTENTE}/chat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify({ pergunta, dados, historico }),
    })
  } catch {
    throw new Error('Não consegui falar com o servidor do assistente. Ele está rodando?')
  }
  const corpo = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(corpo.detail || `Erro ${res.status} no assistente`)
  return corpo // { resposta, fontes, ids_invalidos }
}

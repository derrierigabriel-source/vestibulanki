import { useState, useCallback, useEffect, useRef } from 'react'
import { Timestamp } from 'firebase/firestore'
import { useAuth } from '../context/AuthContext'
import { updateCard } from '../services/cardService'
import { useSpacedRepetition } from './useSpacedRepetition'
import { useGamification } from './useGamification'

// Estatísticas da sessão (mesma fórmula usada antes da gamificação).
function computeSessionStats(results, startTime) {
  const duration = Math.round((Date.now() - startTime) / 1000)
  const maxPoints = results.length * 4
  const deltaSum = results.reduce((s, r) => s + r.points, 0)
  const totalPoints = Math.max(0, maxPoints + deltaSum)
  const ice =
    maxPoints > 0
      ? Math.min(100, Math.max(0, Math.round(((maxPoints + deltaSum) / maxPoints) * 100)))
      : 100
  return { duration, totalPoints, maxPoints, ice, cards: results }
}

export function useStudySession() {
  const { user } = useAuth()
  const { processCardResult } = useSpacedRepetition()
  const { recordCardAnswer, recordStudySession, newSessionId } = useGamification()

  const [sessionCards, setSessionCards] = useState([])
  const [currentIndex, setCurrentIndex] = useState(0)
  const [results, setResults] = useState([])
  const [sessionStartTime, setSessionStartTime] = useState(null)
  const [isFinished, setIsFinished] = useState(false)
  const [finalStats, setFinalStats] = useState(null)
  const [sessionXp, setSessionXp] = useState(0)

  // Identidade e situação da sessão atual, para registrar parciais
  // ao sair (fechar / desmontar) exatamente uma vez.
  const sessionRef = useRef(null) // { id, deckIds, startTime, results, recorded, xpEvents }

  const recordPartialIfNeeded = useCallback(() => {
    const s = sessionRef.current
    if (!s || s.recorded || s.results.length === 0) return
    s.recorded = true
    recordStudySession({
      sessionId: s.id,
      status: 'partial',
      deckIds: s.deckIds,
      stats: computeSessionStats(s.results, s.startTime),
    })
  }, [recordStudySession])

  // Sair no meio da sessão (fechar o modo estudo, trocar de página) registra a parcial.
  useEffect(() => () => recordPartialIfNeeded(), [recordPartialIfNeeded])

  const startSession = useCallback((cards) => {
    recordPartialIfNeeded()
    const startTime = Date.now()
    sessionRef.current = {
      id: newSessionId(),
      deckIds: [...new Set(cards.map((c) => c.deckId))],
      startTime,
      results: [],
      recorded: false,
      xpEvents: [],
    }
    setSessionCards(cards)
    setCurrentIndex(0)
    setResults([])
    setSessionStartTime(startTime)
    setIsFinished(false)
    setFinalStats(null)
    setSessionXp(0)
  }, [newSessionId, recordPartialIfNeeded])

  const answerCard = useCallback(
    async (result, perceived) => {
      const card = sessionCards[currentIndex]
      const { points, nextReview, queue } = processCardResult(result, perceived)

      const historyEntry = {
        result,
        perceived,
        points,
        date: new Date().toISOString(),
      }

      const newHistory = [...(card.history || []), historyEntry]
      const correctCount = newHistory.filter((h) => h.result === 'correct').length
      const correctRate = Math.round((correctCount / newHistory.length) * 100)
      // ICE: começa em 100%, sobe com acertos, cai com erros
      // Fórmula: (maxPossível + deltaAcumulado) / maxPossível × 100, limitado a [0, 100]
      const maxHistoryPoints = newHistory.length * 4
      const deltaSum = newHistory.reduce((s, h) => s + h.points, 0)
      const iceScore = Math.min(
        100,
        Math.max(0, Math.round(((maxHistoryPoints + deltaSum) / maxHistoryPoints) * 100))
      )

      await updateCard(user.uid, card.deckId, card.id, {
        queue,
        nextReview: Timestamp.fromDate(nextReview),
        history: newHistory,
        correctRate,
        iceScore,
      })

      // Cada card respondido conta para a meta e rende XP (mesmo se a sessão for abandonada).
      const session = sessionRef.current
      recordCardAnswer({ correct: result === 'correct', sessionId: session?.id, cardId: card.id })
        .then((r) => {
          if (!r?.xpEvents?.length || sessionRef.current !== session) return
          session.xpEvents.push(...r.xpEvents)
          setSessionXp((x) => x + r.xpGained)
        })

      const cardResult = {
        cardId: card.id,
        deckId: card.deckId,
        front: card.front,
        result,
        perceived,
        points,
      }
      const newResults = [...results, cardResult]
      setResults(newResults)
      if (sessionRef.current) sessionRef.current.results = newResults

      if (currentIndex + 1 >= sessionCards.length) {
        const stats = computeSessionStats(newResults, sessionStartTime)

        const s = sessionRef.current
        if (s && !s.recorded) {
          s.recorded = true
          const r = await recordStudySession({
            sessionId: s.id,
            status: 'completed',
            deckIds: s.deckIds,
            stats,
          })
          if (r?.xpEvents?.length) {
            s.xpEvents.push(...r.xpEvents)
            setSessionXp((x) => x + r.xpGained)
          }
        }

        // xpEvents só para a tela de resultado (não é salvo no documento da sessão)
        setFinalStats({ ...stats, xpEvents: [...(s?.xpEvents || [])] })
        setIsFinished(true)
      } else {
        setCurrentIndex((i) => i + 1)
      }
    },
    [sessionCards, currentIndex, results, sessionStartTime, user, processCardResult, recordCardAnswer, recordStudySession]
  )

  const currentCard = sessionCards[currentIndex]
  const runningMaxPoints = results.length * 4
  const runningDeltaSum = results.reduce((s, r) => s + r.points, 0)
  const runningPoints = Math.max(0, runningMaxPoints + runningDeltaSum)
  const runningIce =
    runningMaxPoints > 0
      ? Math.min(100, Math.max(0, Math.round(((runningMaxPoints + runningDeltaSum) / runningMaxPoints) * 100)))
      : 100

  return {
    sessionCards,
    currentCard,
    currentIndex,
    results,
    isFinished,
    finalStats,
    sessionXp,
    runningPoints,
    runningIce,
    startSession,
    answerCard,
  }
}

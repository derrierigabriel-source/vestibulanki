import { useEffect, useMemo, useState } from 'react'
import { useAuth } from '../context/AuthContext'
import { useGamification } from './useGamification'
import { getDaysRange } from '../services/gamificationService'
import { addDays, lastDayKeys } from '../gamification/time'
import { dayTotals, isStudyDay, isStreakDay } from '../gamification/days'

/**
 * Histórico dos últimos `count` dias (terminando hoje, em America/Sao_Paulo).
 * O dia atual vem em tempo real do GamificationContext.
 */
export function useStudyDays(count) {
  const { user } = useAuth()
  const { todayKey, todayDoc, status } = useGamification()
  const uid = user?.uid
  const fromKey = addDays(todayKey, -(count - 1))
  const requestKey = `${uid}|${fromKey}|${todayKey}|${status}`

  const [result, setResult] = useState({ requestKey: null, days: {}, error: null })

  useEffect(() => {
    if (!uid || status === 'loading') return undefined
    let cancelled = false
    getDaysRange(uid, fromKey, todayKey)
      .then((days) => { if (!cancelled) setResult({ requestKey, days, error: null }) })
      .catch((error) => {
        console.error('[gamificação] erro ao ler histórico de dias', error)
        if (!cancelled) setResult({ requestKey, days: {}, error })
      })
    return () => { cancelled = true }
  }, [uid, fromKey, todayKey, status, requestKey])

  const days = useMemo(() => {
    const source = { ...result.days }
    if (todayDoc) source[todayKey] = todayDoc
    return lastDayKeys(count, todayKey).map((key) => {
      const doc = source[key] || null
      return {
        key,
        ...dayTotals(doc),
        goal: doc?.goal ?? null,
        goalMet: doc?.goalMet === true,
        studied: isStudyDay(doc),
        streakDay: isStreakDay(doc),
      }
    })
  }, [result.days, todayDoc, todayKey, count])

  return { days, loading: result.requestKey !== requestKey, error: result.error }
}

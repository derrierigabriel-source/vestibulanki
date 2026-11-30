import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { getDoc } from 'firebase/firestore'
import { useAuth } from './AuthContext'
import { GamificationContext } from './gamificationContextValue'
import * as svc from '../services/gamificationService'
import { migrateIfNeeded, scanSpecialAchievements, ACHIEVEMENTS_SCAN_KEY } from '../services/migrationService'
import {
  ACHIEVEMENTS_BY_ID, achievementXp, computeMetrics, eligibleAchievements, isPerfectSession, isSimulationAce,
} from '../gamification/achievements'
import AchievementToastStack from '../components/Gamification/AchievementToastStack'
import { toDayKey } from '../gamification/time'
import { effectiveStreak, normalizeStreak } from '../gamification/streak'
import { levelFromXp, levelProgress, levelTitle } from '../gamification/levels'
import { XP_MIGRATION_EVENT_ID } from '../gamification/xpMigration'
import { XP } from '../gamification/xpRules'
import LevelUpModal from '../components/Gamification/LevelUpModal'
import {
  dayTotals, isStudyDay, isStreakDay, resolveGoalMet, normalizeDailyGoal, goalProgress, DEFAULT_DAILY_GOAL,
} from '../gamification/days'

const log = (msg, err) => console.error(`[gamificação] ${msg}`, err)

/**
 * Provedor da gamificação (área logada).
 * - roda a migração histórica uma vez por usuário;
 * - mantém estado, perfil e dia atual em tempo real;
 * - serializa as gravações de atividade numa fila, para que cada uma seja
 *   calculada sobre o resultado da anterior (sem contagem duplicada).
 */
export function GamificationProvider({ children }) {
  const { user } = useAuth()
  const uid = user?.uid

  const [todayKey, setTodayKey] = useState(() => toDayKey())
  const [migration, setMigration] = useState({ uid: null, status: 'loading', error: null })
  const [state, setState] = useState(null)
  const [profile, setProfile] = useState(null)
  const [today, setToday] = useState({ key: null, data: null })
  const [celebration, setCelebration] = useState(null) // { type: 'levelUp', level }
  const [allDays, setAllDays] = useState({ uid: null, days: null })
  const [achievements, setAchievements] = useState({ uid: null, map: null })
  const [toasts, setToasts] = useState([])

  // Valores mais recentes para as gravações (lidos só dentro de callbacks).
  const live = useRef({
    stateLoaded: false, streak: null, xp: 0, level: null, silent: false,
    dayKey: null, day: null,
    dailyGoal: DEFAULT_DAILY_GOAL,
  })
  const readyRef = useRef(Promise.resolve())
  const queueRef = useRef(Promise.resolve())
  const recordedRef = useRef(new Set())
  const pendingAchRef = useRef(new Set())   // conquistas em desbloqueio (evita repetição)
  const initialAchRef = useRef(null)        // uid cuja avaliação inicial já rodou
  const achievementsRef = useRef(null)      // conquistas desbloqueadas (para callbacks)

  // Virada do dia em America/Sao_Paulo
  useEffect(() => {
    const id = setInterval(() => setTodayKey(toDayKey()), 60_000)
    return () => clearInterval(id)
  }, [])

  // Migração histórica
  useEffect(() => {
    if (!uid) return undefined
    let cancelled = false
    const run = migrateIfNeeded(uid)
    readyRef.current = run.catch(() => {})
    run
      .then(() => { if (!cancelled) setMigration({ uid, status: 'ready', error: null }) })
      .catch((err) => {
        log('falha na migração histórica', err)
        if (!cancelled) setMigration({ uid, status: 'error', error: err })
      })
    return () => { cancelled = true }
  }, [uid])

  // Estado da gamificação e perfil
  useEffect(() => {
    if (!uid) return undefined
    const offState = svc.subscribeState(uid, (data) => {
      const l = live.current
      const xp = Number(data?.xp) || 0
      const level = levelFromXp(xp)
      // Comemora subida de nível conquistada ao vivo (não no primeiro carregamento
      // nem quando o XP veio da migração retroativa).
      const fromMigration = (data?.lastEvents || []).includes(XP_MIGRATION_EVENT_ID)
      if (l.level != null && level > l.level && !fromMigration && !l.silent) {
        setCelebration({ type: 'levelUp', level, key: `${level}-${Date.now()}` })
      }
      l.stateLoaded = true
      l.streak = data?.streak || null
      l.xp = xp
      l.level = level
      setState(data)
    }, (err) => log('erro ao ler estado', err))
    const offProfile = svc.subscribeUserProfile(uid, (data) => {
      live.current.dailyGoal = normalizeDailyGoal(data?.dailyGoal ?? DEFAULT_DAILY_GOAL)
      setProfile(data)
    }, (err) => log('erro ao ler perfil', err))
    return () => { offState(); offProfile() }
  }, [uid])

  // Histórico completo de dias (para métricas das conquistas), após a migração
  useEffect(() => {
    if (!uid || migration.uid !== uid || migration.status === 'loading') return undefined
    let cancelled = false
    svc.getAllDays(uid)
      .then((days) => { if (!cancelled) setAllDays({ uid, days }) })
      .catch((err) => log('erro ao ler histórico de dias', err))
    return () => { cancelled = true }
  }, [uid, migration])

  // Conquistas desbloqueadas
  useEffect(() => {
    if (!uid) return undefined
    return svc.subscribeAchievements(uid, (map) => setAchievements({ uid, map }),
      (err) => log('erro ao ler conquistas', err))
  }, [uid])

  // Documento do dia atual
  useEffect(() => {
    if (!uid) return undefined
    return svc.subscribeDay(uid, todayKey, (data) => {
      live.current.dayKey = todayKey
      live.current.day = data
      setToday({ key: todayKey, data })
    }, (err) => log('erro ao ler o dia', err))
  }, [uid, todayKey])

  // ─── Gravações ────────────────────────────────────────────────────────────

  const enqueue = useCallback((task) => {
    const run = queueRef.current.then(async () => {
      await readyRef.current
      return task()
    })
    queueRef.current = run.catch(() => {})
    return run
  }, [])

  const contextFor = useCallback(async (dayKey) => {
    const l = live.current
    if (!l.stateLoaded) {
      const snap = await getDoc(svc.stateRef(uid))
      l.stateLoaded = true
      l.streak = snap.exists() ? snap.data().streak || null : null
      l.xp = snap.exists() ? Number(snap.data().xp) || 0 : 0
    }
    let day = l.day
    if (l.dayKey !== dayKey) {
      day = await svc.getDay(uid, dayKey)
      l.dayKey = dayKey
      l.day = day
    }
    return { streak: l.streak, day, dailyGoal: l.dailyGoal, xp: l.xp }
  }, [uid])

  const stage = useCallback((label, build) => enqueue(async () => {
    const dayKey = toDayKey()
    const ctx = await contextFor(dayKey)
    const result = build({ ctx, dayKey })
    // Atualização otimista: a próxima atividade da fila parte deste resultado.
    live.current.streak = result.streak
    live.current.xp = result.xp
    if (live.current.dayKey === dayKey) live.current.day = result.day
    result.commit.catch((err) => log(`falha ao gravar ${label}`, err))
    return { dayKey, xpGained: result.xpGained, xpEvents: result.xpEvents }
  }), [enqueue, contextFor])

  // ─── Conquistas ───────────────────────────────────────────────────────────

  const pushToast = useCallback((toast) => {
    setToasts((list) => [...list, { ...toast, key: `${toast.id || 'resumo'}-${Date.now()}-${list.length}` }])
  }, [])
  const dismissToast = useCallback((key) => setToasts((list) => list.filter((t) => t.key !== key)), [])

  /** Desbloqueia uma conquista (idempotente). Resolve true se gravou. */
  const unlock = useCallback((id, { silent = false } = {}) => {
    const achievement = ACHIEVEMENTS_BY_ID[id]
    if (!uid || !achievement || pendingAchRef.current.has(id)) return Promise.resolve(false)
    pendingAchRef.current.add(id)
    return enqueue(async () => {
      const ctx = await contextFor(toDayKey())
      const xpReward = achievementXp(achievement)
      const result = svc.unlockAchievement(uid, { achievement, xpReward, ctx })
      live.current.xp = result.xp
      return result.commit
    })
      .then(() => {
        if (!silent) pushToast({ id, achievement, xp: achievementXp(achievement) })
        return true
      })
      .catch((err) => {
        log(`falha ao desbloquear ${id}`, err)
        return false
      })
  }, [uid, enqueue, contextFor, pushToast])

  const recordCardAnswer = useCallback(({ correct, sessionId, cardId }) => {
    if (!uid) return Promise.resolve(null)
    const key = `card:${sessionId}:${cardId}`
    if (sessionId && cardId) {
      if (recordedRef.current.has(key)) return Promise.resolve(null)
      recordedRef.current.add(key)
    }
    return stage('card respondido', ({ ctx, dayKey }) =>
      svc.recordCardAnswer(uid, { correct: !!correct, sessionId, cardId, ctx, dayKey }),
    ).catch((err) => log('falha ao registrar card', err))
  }, [uid, stage])

  const recordStudySession = useCallback(({ sessionId, status, deckIds, stats }) => {
    if (!uid || !sessionId) return Promise.resolve(null)
    const key = `session:${sessionId}`
    if (recordedRef.current.has(key)) return Promise.resolve(null)
    recordedRef.current.add(key)
    const result = stage('sessão', ({ ctx, dayKey }) =>
      svc.recordStudySession(uid, { sessionId, status, deckIds, stats, ctx, dayKey }),
    ).catch((err) => log('falha ao registrar sessão', err))
    // Conquista especial avaliada no momento da atividade
    if (isPerfectSession({ status, cards: stats?.cards }) && !achievementsRef.current?.perfect_session) {
      unlock('perfect_session')
    }
    return result
  }, [uid, stage, unlock])

  const recordSimulation = useCallback(({ simulationId, data }) => {
    if (!uid || !simulationId) return Promise.resolve(null)
    const key = `simulation:${simulationId}`
    if (recordedRef.current.has(key)) return Promise.resolve(null)
    recordedRef.current.add(key)
    const result = stage('simulado', ({ ctx, dayKey }) =>
      svc.recordSimulation(uid, { simulationId, data, ctx, dayKey }),
    ).catch((err) => log('falha ao registrar simulado', err))
    if (isSimulationAce(data?.answers) && !achievementsRef.current?.sim_ace) unlock('sim_ace')
    return result
  }, [uid, stage, unlock])

  const setDailyGoal = useCallback((goal) => svc.setDailyGoal(uid, goal), [uid])
  const closeCelebration = useCallback(() => setCelebration(null), [])
  const newSessionId = useCallback(() => svc.newSessionId(uid), [uid])
  const newSimulationId = useCallback(() => svc.newSimulationId(uid), [uid])

  // Métricas das conquistas: histórico de dias + dia atual ao vivo + estado
  const unlockedMap = achievements.uid === uid ? achievements.map : null
  const metrics = useMemo(() => {
    if (allDays.uid !== uid || !allDays.days) return null
    const days = { ...allDays.days }
    if (today.key === todayKey && today.data) days[todayKey] = today.data
    return computeMetrics(days, state)
  }, [allDays, uid, today, todayKey, state])

  useEffect(() => { achievementsRef.current = unlockedMap }, [unlockedMap])

  // Desbloqueio automático. A primeira avaliação após o login é retroativa:
  // desbloqueia em silêncio e mostra um único aviso-resumo.
  useEffect(() => {
    if (!uid || !metrics || !unlockedMap || migration.status !== 'ready') return
    const isInitial = initialAchRef.current !== uid
    initialAchRef.current = uid
    const eligible = eligibleAchievements(metrics, Object.keys(unlockedMap))
      .filter((a) => !pendingAchRef.current.has(a.id))

    if (!isInitial) {
      eligible.forEach((a) => unlock(a.id))
      return
    }

    const scanDone = state?.migrations?.[ACHIEVEMENTS_SCAN_KEY] === 'done'
    // Dispara já (marca como pendente na hora) para não haver avisos duplicados.
    live.current.silent = true
    const pending = eligible.map((a) => unlock(a.id, { silent: true }))
    const runInitial = async () => {
      if (!scanDone) {
        try {
          const special = await scanSpecialAchievements(uid)
          special.filter((id) => !unlockedMap[id]).forEach((id) => pending.push(unlock(id, { silent: true })))
        } catch (err) {
          log('erro na varredura de conquistas especiais', err)
        }
      }
      const results = await Promise.all(pending)
      live.current.silent = false
      const count = results.filter(Boolean).length
      if (count > 0) pushToast({ summary: count })
      if (!scanDone) {
        svc.markMigrationDone(uid, ACHIEVEMENTS_SCAN_KEY).catch((err) => log('erro ao marcar varredura', err))
      }
    }
    runInitial()
  }, [uid, metrics, unlockedMap, migration.status, state, unlock, pushToast])

  // ─── Valor exposto ────────────────────────────────────────────────────────

  const value = useMemo(() => {
    const todayDoc = today.key === todayKey ? today.data : null
    const totals = dayTotals(todayDoc)
    const dailyGoal = normalizeDailyGoal(profile?.dailyGoal ?? DEFAULT_DAILY_GOAL)
    const streak = normalizeStreak(state?.streak)
    const status = migration.uid === uid ? migration.status : 'loading'
    const xp = Number(state?.xp) || 0
    const progress = levelProgress(xp)

    return {
      status, // 'loading' | 'ready' | 'error'
      ready: status === 'ready',
      error: migration.uid === uid ? migration.error : null,
      todayKey,
      todayDoc,
      today: totals,
      dailyGoal,
      goalPct: goalProgress(totals.cards, dailyGoal),
      goalMet: resolveGoalMet(todayDoc, dailyGoal),
      studiedToday: isStudyDay(todayDoc),
      // Streak garantido hoje: sessão concluída ou simulado entregue
      streakSecured: isStreakDay(todayDoc),
      streak: effectiveStreak(streak, todayKey),
      bestStreak: streak.best,
      lastStudyDay: streak.lastDay,
      xp,
      level: progress.level,
      levelTitle: levelTitle(progress.level),
      levelProgress: progress,
      xpToday: Number(todayDoc?.xp) || 0,
      xpDailyCap: XP.DAILY_CAP,
      achievements: unlockedMap || {},
      achievementsLoaded: !!unlockedMap && !!metrics,
      metrics: metrics || computeMetrics({}, state),
      recordCardAnswer,
      recordStudySession,
      recordSimulation,
      setDailyGoal,
      newSessionId,
      newSimulationId,
    }
  }, [
    today, todayKey, profile, state, migration, uid, unlockedMap, metrics,
    recordCardAnswer, recordStudySession, recordSimulation, setDailyGoal, newSessionId, newSimulationId,
  ])

  return (
    <GamificationContext.Provider value={value}>
      {children}
      {celebration?.type === 'levelUp' && (
        <LevelUpModal
          key={celebration.key}
          level={celebration.level}
          title={levelTitle(celebration.level)}
          onClose={closeCelebration}
        />
      )}
      <AchievementToastStack toasts={toasts} onDismiss={dismissToast} />
    </GamificationContext.Provider>
  )
}

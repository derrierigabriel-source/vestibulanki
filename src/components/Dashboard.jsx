import { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthContext'
import { getDecks } from '../services/deckService'
import { getCards } from '../services/cardService'
import { getSessions } from '../services/statsService'
import {
  BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell, Legend,
} from 'recharts'
import { Target, BookOpen, AlertCircle, TrendingUp, Calendar, Pencil } from 'lucide-react'
import { useGamification } from '../hooks/useGamification'
import { useStudyDays } from '../hooks/useStudyDays'
import { toDayKey, weekdayOfKey } from '../gamification/time'
import StreakFlame from './Gamification/StreakFlame'
import StreakCalendar from './Gamification/StreakCalendar'
import DailyGoalRing from './Gamification/DailyGoalRing'
import DailyGoalSettings from './Gamification/DailyGoalSettings'
import XpBar from './Gamification/XpBar'
import AchievementsPreview from './Gamification/AchievementsPreview'

const QUEUE_COLORS = {
  urgent: '#EF4444',
  soon: '#F59E0B',
  consolidated: '#10B981',
}

const DAYS = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb']

export default function Dashboard() {
  const { user } = useAuth()
  // Streak, meta e histórico diário persistidos (Fase 1 da gamificação)
  const {
    streak, bestStreak, streakSecured, today, dailyGoal, goalPct, goalMet, setDailyGoal,
  } = useGamification()
  const { days: last7Days } = useStudyDays(7)
  const [editingGoal, setEditingGoal] = useState(false)
  const [loading, setLoading] = useState(true)
  const [stats, setStats] = useState({
    iceByDay: {},
    queueDist: [],
    worstCards: [],
    totalDecks: 0,
    totalCards: 0,
  })

  useEffect(() => {
    const load = async () => {
      setLoading(true)
      try {
        const [decks, sessions] = await Promise.all([
          getDecks(user.uid),
          getSessions(user.uid, 30),
        ])

        // Fetch all cards
        let allCards = []
        for (const deck of decks) {
          const cards = await getCards(user.uid, deck.id)
          allCards = allCards.concat(cards.map((c) => ({ ...c, deckId: deck.id, deckName: deck.name })))
        }

        // Queue distribution
        const queueCount = { urgent: 0, soon: 0, consolidated: 0 }
        allCards.forEach((c) => {
          if (queueCount[c.queue] !== undefined) queueCount[c.queue]++
        })
        const queueDist = Object.entries(queueCount).map(([name, value]) => ({
          name: name === 'urgent' ? 'Urgente' : name === 'soon' ? 'Em breve' : 'Consolidado',
          value,
          color: QUEUE_COLORS[name],
        }))

        // Worst cards (lowest iceScore)
        const worstCards = [...allCards]
          .filter((c) => c.history?.length > 0)
          .sort((a, b) => (a.iceScore ?? 50) - (b.iceScore ?? 50))
          .slice(0, 5)

        // ICE médio por dia (America/Sao_Paulo) das sessões recentes
        const iceAcc = {}
        sessions.forEach((s) => {
          const key = toDayKey(s.date)
          if (!key) return
          iceAcc[key] = iceAcc[key] || { sum: 0, n: 0 }
          iceAcc[key].sum += s.ice || 0
          iceAcc[key].n += 1
        })
        const iceByDay = Object.fromEntries(
          Object.entries(iceAcc).map(([k, v]) => [k, Math.round(v.sum / v.n)]),
        )

        setStats({
          iceByDay,
          queueDist,
          worstCards,
          totalDecks: decks.length,
          totalCards: allCards.length,
        })
      } catch (e) {
        console.error(e)
      }
      setLoading(false)
    }
    load()
  }, [user.uid])

  if (loading) {
    return (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {[...Array(8)].map((_, i) => (
          <div key={i} className="h-32 bg-stone-100 dark:bg-stone-800 rounded-2xl animate-pulse" />
        ))}
      </div>
    )
  }

  // Cards por dia vêm do histórico persistido (users/{uid}/days)
  const weekData = last7Days.map((d) => ({
    label: DAYS[weekdayOfKey(d.key)],
    cards: d.cards,
    ice: stats.iceByDay[d.key] || 0,
  }))

  return (
    <div className="space-y-4">
      {/* Nível e XP */}
      <div className="gm-card">
        <XpBar />
      </div>

      {/* Top KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-xs text-stone-500 dark:text-stone-400">Streak</span>
          </div>
          <StreakFlame streak={streak} best={bestStreak} secured={streakSecured} />
        </div>

        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4">
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="flex items-center gap-2">
              <Target className="w-4 h-4 text-teal-500" />
              <span className="text-xs text-stone-500 dark:text-stone-400">Hoje</span>
            </span>
            <button
              type="button"
              onClick={() => setEditingGoal(true)}
              className="p-1 rounded-md text-stone-400 hover:text-stone-700 dark:hover:text-stone-200 hover:bg-stone-100 dark:hover:bg-stone-800 transition-colors"
              aria-label="Editar meta diária"
              title="Editar meta diária"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          </div>
          <div className="flex items-center gap-3">
            <DailyGoalRing cards={today.cards} goal={dailyGoal} size={56} stroke={6} />
            <div className="min-w-0">
              <div className="text-3xl font-bold text-stone-900 dark:text-white leading-none">{today.cards}</div>
              <p className="text-xs text-stone-400 mt-1">
                {goalMet ? 'Meta batida!' : `Meta: ${dailyGoal} cards · ${goalPct}%`}
              </p>
            </div>
          </div>
        </div>

        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <BookOpen className="w-4 h-4 text-blue-500" />
            <span className="text-xs text-stone-500 dark:text-stone-400">Baralhos</span>
          </div>
          <div className="text-3xl font-bold text-stone-900 dark:text-white">{stats.totalDecks}</div>
          <p className="text-xs text-stone-400 mt-0.5">{stats.totalCards} cards no total</p>
        </div>

        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4">
          <div className="flex items-center gap-2 mb-2">
            <AlertCircle className="w-4 h-4 text-red-500" />
            <span className="text-xs text-stone-500 dark:text-stone-400">Urgentes</span>
          </div>
          <div className="text-3xl font-bold text-stone-900 dark:text-white">
            {stats.queueDist.find((q) => q.name === 'Urgente')?.value || 0}
          </div>
          <p className="text-xs text-stone-400 mt-0.5">para revisar agora</p>
        </div>
      </div>

      {/* Calendário de dias estudados */}
      <StreakCalendar />

      {/* Conquistas */}
      <AchievementsPreview />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Bar chart */}
        <div className="lg:col-span-2 bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4">
          <div className="flex items-center gap-2 mb-4">
            <TrendingUp className="w-4 h-4 text-stone-400" />
            <h3 className="text-sm font-semibold text-stone-700 dark:text-stone-300">
              Últimos 7 dias
            </h3>
          </div>
          <ResponsiveContainer width="100%" height={160}>
            <BarChart data={weekData} margin={{ top: 0, right: 0, bottom: 0, left: -20 }}>
              <XAxis dataKey="label" tick={{ fontSize: 11, fill: '#9CA3AF' }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: '#9CA3AF' }} axisLine={false} tickLine={false} />
              <Tooltip
                contentStyle={{ background: '#1C1917', border: 'none', borderRadius: 12, fontSize: 12 }}
                labelStyle={{ color: '#D6D3D1' }}
              />
              <Bar dataKey="cards" fill="#0D9488" radius={[4, 4, 0, 0]} name="Cards" />
            </BarChart>
          </ResponsiveContainer>
        </div>

        {/* Donut */}
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4">
          <div className="flex items-center gap-2 mb-4">
            <Calendar className="w-4 h-4 text-stone-400" />
            <h3 className="text-sm font-semibold text-stone-700 dark:text-stone-300">Filas</h3>
          </div>
          <ResponsiveContainer width="100%" height={160}>
            <PieChart>
              <Pie
                data={stats.queueDist}
                dataKey="value"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={45}
                outerRadius={65}
                paddingAngle={3}
              >
                {stats.queueDist.map((entry, i) => (
                  <Cell key={i} fill={entry.color} />
                ))}
              </Pie>
              <Legend iconSize={8} iconType="circle" wrapperStyle={{ fontSize: 11 }} />
              <Tooltip contentStyle={{ background: '#1C1917', border: 'none', borderRadius: 12, fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </div>

      {/* Worst cards */}
      {stats.worstCards.length > 0 && (
        <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl p-4">
          <h3 className="text-sm font-semibold text-stone-700 dark:text-stone-300 mb-3">
            Top 5 cards mais problemáticos
          </h3>
          <div className="space-y-2">
            {stats.worstCards.map((card, i) => (
              <div key={card.id} className="flex items-center gap-3">
                <span className="w-5 h-5 rounded-full bg-red-100 dark:bg-red-900/20 text-red-500 text-xs flex items-center justify-center font-bold flex-shrink-0">
                  {i + 1}
                </span>
                <div className="flex-1 min-w-0">
                  <p className="text-sm text-stone-700 dark:text-stone-300 truncate">{card.front}</p>
                  <p className="text-xs text-stone-400">{card.deckName}</p>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <div className="h-1.5 w-16 bg-stone-100 dark:bg-stone-700 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-red-400 rounded-full"
                      style={{ width: `${card.iceScore ?? 0}%` }}
                    />
                  </div>
                  <span className="text-xs font-medium text-red-500 w-8">{card.iceScore ?? 0}%</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {editingGoal && (
        <DailyGoalSettings
          currentGoal={dailyGoal}
          onSave={setDailyGoal}
          onClose={() => setEditingGoal(false)}
        />
      )}
    </div>
  )
}

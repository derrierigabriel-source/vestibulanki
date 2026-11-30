import { useMemo, useState } from 'react'
import { Trophy, Loader2 } from 'lucide-react'
import { useGamification } from '../hooks/useGamification'
import AchievementCard from '../components/Gamification/AchievementCard'
import { ACHIEVEMENTS, CATEGORIES, RARITIES, achievementProgress } from '../gamification/achievements'
import '../components/Gamification/achievements.css'

const RARITY_ORDER = { common: 0, rare: 1, epic: 2, legendary: 3 }

export default function Achievements() {
  const { achievements, achievementsLoaded, metrics } = useGamification()
  const [filter, setFilter] = useState('all')

  const unlockedCount = ACHIEVEMENTS.filter((a) => achievements[a.id]).length
  const xpFromAchievements = Object.values(achievements).reduce((s, a) => s + (a.xpReward || 0), 0)

  const byRarity = Object.keys(RARITIES).map((r) => ({
    rarity: r,
    total: ACHIEVEMENTS.filter((a) => a.rarity === r).length,
    unlocked: ACHIEVEMENTS.filter((a) => a.rarity === r && achievements[a.id]).length,
  }))

  // Desbloqueadas primeiro (mais recentes), depois as mais próximas de completar
  const list = useMemo(() => {
    const filtered = ACHIEVEMENTS.filter((a) => filter === 'all' || a.category === filter)
    return [...filtered].sort((a, b) => {
      const ua = achievements[a.id], ub = achievements[b.id]
      if (!!ua !== !!ub) return ua ? -1 : 1
      if (!ua) {
        const pa = achievementProgress(a, metrics).pct, pb = achievementProgress(b, metrics).pct
        if (pa !== pb) return pb - pa
      }
      return RARITY_ORDER[a.rarity] - RARITY_ORDER[b.rarity]
    })
  }, [filter, achievements, metrics])

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Cabeçalho */}
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ width: 40, height: 40, borderRadius: 12, background: 'var(--warning-soft)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <Trophy style={{ width: 20, height: 20, color: 'var(--warning)' }} />
        </div>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 700, color: 'var(--fg-1)' }}>Conquistas</h1>
          <p style={{ margin: 0, fontSize: 13, color: 'var(--fg-3)' }}>Desbloqueadas automaticamente conforme você estuda</p>
        </div>
      </div>

      {/* Resumo */}
      <div className="gm-card" style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <p style={{ margin: 0, fontSize: 11, color: 'var(--fg-4)', textTransform: 'uppercase', letterSpacing: '.08em' }}>Desbloqueadas</p>
          <p style={{ margin: '2px 0 0', fontSize: 26, fontWeight: 800, color: 'var(--fg-1)', fontVariantNumeric: 'tabular-nums' }}>
            {unlockedCount}<span style={{ fontSize: 15, color: 'var(--fg-3)', fontWeight: 600 }}> / {ACHIEVEMENTS.length}</span>
          </p>
          <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--warning)', fontWeight: 600 }}>+{xpFromAchievements} XP em conquistas</p>
        </div>
        <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
          {byRarity.map(({ rarity, total, unlocked }) => (
            <div key={rarity} style={{ textAlign: 'center', minWidth: 56 }}>
              <span className="gm-rarity" style={{ '--gm-ach-color': RARITIES[rarity].color }}>{RARITIES[rarity].label}</span>
              <p style={{ margin: '4px 0 0', fontSize: 15, fontWeight: 700, color: 'var(--fg-1)', fontVariantNumeric: 'tabular-nums' }}>
                {unlocked}/{total}
              </p>
            </div>
          ))}
        </div>
      </div>

      {/* Filtros por categoria */}
      <div className="gm-chips" role="tablist" aria-label="Categorias">
        {[['all', 'Todas'], ...Object.entries(CATEGORIES)].map(([key, label]) => (
          <button
            key={key}
            type="button"
            role="tab"
            aria-selected={filter === key}
            className={`gm-chip${filter === key ? ' is-active' : ''}`}
            onClick={() => setFilter(key)}
          >
            {label}
          </button>
        ))}
      </div>

      {!achievementsLoaded ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 40 }}>
          <Loader2 className="animate-spin" style={{ width: 28, height: 28, color: 'var(--accent)' }} />
        </div>
      ) : (
        <div className="gm-ach-grid">
          {list.map((a) => (
            <AchievementCard key={a.id} achievement={a} unlockedData={achievements[a.id]} metrics={metrics} />
          ))}
        </div>
      )}
    </div>
  )
}

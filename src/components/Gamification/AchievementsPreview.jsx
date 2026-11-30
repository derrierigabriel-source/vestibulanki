import { Link } from 'react-router-dom'
import { Trophy, ArrowRight } from 'lucide-react'
import { useGamification } from '../../hooks/useGamification'
import AchievementBadge from './AchievementBadge'
import { ACHIEVEMENTS, achievementProgress } from '../../gamification/achievements'
import { toDate } from '../../gamification/time'
import './achievements.css'
import './gamification.css'

/** Resumo de conquistas para o Dashboard: últimas desbloqueadas e a próxima. */
export default function AchievementsPreview() {
  const { achievements, metrics } = useGamification()

  const unlocked = ACHIEVEMENTS
    .filter((a) => achievements[a.id])
    .sort((a, b) => (toDate(achievements[b.id].unlockedAt)?.getTime() || 0) - (toDate(achievements[a.id].unlockedAt)?.getTime() || 0))
  const next = ACHIEVEMENTS
    .filter((a) => !achievements[a.id] && !a.special)
    .map((a) => ({ a, p: achievementProgress(a, metrics) }))
    .sort((x, y) => y.p.pct - x.p.pct)[0]

  return (
    <div className="gm-card">
      <div className="gm-card__head">
        <h3 className="gm-card__title">
          <Trophy style={{ width: 15, height: 15, color: 'var(--warning)' }} />
          Conquistas
          <span className="gm-muted" style={{ fontWeight: 500 }}>{unlocked.length}/{ACHIEVEMENTS.length}</span>
        </h3>
        <Link to="/achievements" style={{ fontSize: 12, color: 'var(--accent)', textDecoration: 'none', fontWeight: 500, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          Ver todas <ArrowRight style={{ width: 12, height: 12 }} />
        </Link>
      </div>

      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center' }}>
        {unlocked.slice(0, 6).map((a) => (
          <span key={a.id} title={`${a.title}: ${a.description}`}>
            <AchievementBadge achievement={a} unlocked size={42} />
          </span>
        ))}
        {unlocked.length === 0 && (
          <p className="gm-muted" style={{ margin: 0 }}>Conclua sua primeira sessão para desbloquear a primeira conquista.</p>
        )}
      </div>

      {next && (
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--border-subtle)' }}>
          <AchievementBadge achievement={next.a} unlocked={false} size={36} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <p style={{ margin: 0, fontSize: 12, color: 'var(--fg-3)' }}>
              Próxima: <strong style={{ color: 'var(--fg-1)' }}>{next.a.title}</strong> · {next.a.description}
            </p>
            <div className="gm-ach-progress" style={{ '--gm-ach-color': 'var(--accent)' }}>
              <div style={{ width: `${next.p.pct}%` }} />
            </div>
          </div>
          <span className="gm-muted" style={{ fontVariantNumeric: 'tabular-nums' }}>{next.p.pct}%</span>
        </div>
      )}
    </div>
  )
}

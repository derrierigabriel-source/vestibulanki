import AchievementBadge from './AchievementBadge'
import { RARITIES, METRIC_LABELS, achievementProgress, achievementXp } from '../../gamification/achievements'
import { toDate } from '../../gamification/time'
import './achievements.css'

const fmt = (n) => n.toLocaleString('pt-BR')

/** Card de conquista com raridade, recompensa e progresso. */
export default function AchievementCard({ achievement, unlockedData, metrics }) {
  const unlocked = !!unlockedData
  const rarity = RARITIES[achievement.rarity]
  const progress = achievementProgress(achievement, metrics, unlocked)
  const date = unlocked ? toDate(unlockedData.unlockedAt) : null

  return (
    <article
      className={`gm-ach-card${unlocked ? '' : ' is-locked'}`}
      style={{ '--gm-ach-color': rarity.color }}
      aria-label={`${achievement.title}${unlocked ? ' (desbloqueada)' : ''}`}
    >
      <AchievementBadge achievement={achievement} unlocked={unlocked} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
          <h3 className="gm-ach-card__title">{achievement.title}</h3>
          <span className="gm-rarity">{rarity.label}</span>
        </div>
        <p className="gm-ach-card__desc">{achievement.description}</p>

        {unlocked ? (
          <p style={{ margin: '8px 0 0', fontSize: 11, color: 'var(--fg-3)', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
            <span>Desbloqueada{date ? ` em ${date.toLocaleDateString('pt-BR')}` : ''}</span>
            <strong style={{ color: 'var(--warning)', whiteSpace: 'nowrap' }}>+{unlockedData.xpReward ?? achievementXp(achievement)} XP</strong>
          </p>
        ) : achievement.special ? (
          <p style={{ margin: '8px 0 0', fontSize: 11, color: 'var(--fg-4)', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
            <span>Conquista especial</span>
            <span style={{ whiteSpace: 'nowrap' }}>+{achievementXp(achievement)} XP</span>
          </p>
        ) : (
          <>
            <div
              className="gm-ach-progress"
              role="progressbar"
              aria-valuemin={0}
              aria-valuemax={progress.target}
              aria-valuenow={progress.current}
            >
              <div style={{ width: `${progress.pct}%` }} />
            </div>
            <p style={{ margin: '5px 0 0', fontSize: 11, color: 'var(--fg-4)', display: 'flex', justifyContent: 'space-between', gap: 8 }}>
              <span>
                {achievement.metric === 'level'
                  ? `Nível ${fmt(progress.current)} de ${fmt(progress.target)}`
                  : `${fmt(progress.current)}/${fmt(progress.target)} ${METRIC_LABELS[achievement.metric] || ''}`}
              </span>
              <span style={{ whiteSpace: 'nowrap' }}>+{achievementXp(achievement)} XP</span>
            </p>
          </>
        )}
      </div>
    </article>
  )
}

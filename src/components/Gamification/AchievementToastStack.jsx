import { useEffect } from 'react'
import { Trophy } from 'lucide-react'
import AchievementBadge from './AchievementBadge'
import { RARITIES } from '../../gamification/achievements'
import './achievements.css'
import './xp.css'

const DURATION = 5000

function Toast({ toast, onDismiss }) {
  useEffect(() => {
    const t = setTimeout(() => onDismiss(toast.key), DURATION)
    return () => clearTimeout(t)
  }, [toast.key, onDismiss])

  // Aviso-resumo (desbloqueios retroativos)
  if (toast.summary) {
    return (
      <div className="gm-toast" role="status" onClick={() => onDismiss(toast.key)} style={{ '--gm-toast-ms': `${DURATION}ms` }}>
        <span className="gm-level" style={{ '--gm-level-size': '40px', borderRadius: '32%' }}>
          <Trophy style={{ width: 18, height: 18 }} />
        </span>
        <div style={{ minWidth: 0 }}>
          <p style={{ margin: 0, fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: 'var(--accent)' }}>
            Conquistas desbloqueadas
          </p>
          <p style={{ margin: '2px 0 0', fontSize: 14, fontWeight: 600, color: 'var(--fg-1)' }}>
            Você já tinha {toast.summary} {toast.summary === 1 ? 'conquista' : 'conquistas'}!
          </p>
          <p style={{ margin: '1px 0 0', fontSize: 12, color: 'var(--fg-3)' }}>Veja todas em Conquistas.</p>
        </div>
      </div>
    )
  }

  const { achievement, xp } = toast
  const rarity = RARITIES[achievement.rarity]
  return (
    <div
      className="gm-toast"
      role="status"
      onClick={() => onDismiss(toast.key)}
      style={{ '--gm-ach-color': rarity.color, '--gm-toast-ms': `${DURATION}ms` }}
    >
      <AchievementBadge achievement={achievement} unlocked size={44} />
      <div style={{ minWidth: 0, flex: 1 }}>
        <p style={{ margin: 0, fontSize: 11, fontWeight: 700, letterSpacing: '.08em', textTransform: 'uppercase', color: rarity.color }}>
          Conquista {rarity.label.toLowerCase()}!
        </p>
        <p style={{ margin: '2px 0 0', fontSize: 14, fontWeight: 600, color: 'var(--fg-1)' }}>{achievement.title}</p>
        <p style={{ margin: '1px 0 0', fontSize: 12, color: 'var(--fg-3)' }}>{achievement.description}</p>
      </div>
      <span className="gm-xp-pill">+{xp} XP</span>
    </div>
  )
}

/** Pilha de avisos de conquistas (canto superior; topo no celular). */
export default function AchievementToastStack({ toasts, onDismiss }) {
  if (!toasts.length) return null
  return (
    <div className="gm-toasts" aria-live="polite">
      {toasts.slice(-4).map((t) => <Toast key={t.key} toast={t} onDismiss={onDismiss} />)}
    </div>
  )
}

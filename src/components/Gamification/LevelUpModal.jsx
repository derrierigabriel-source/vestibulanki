import { useEffect, useMemo } from 'react'
import LevelBadge from './LevelBadge'
import { isTitleUnlock, nextTitle } from '../../gamification/levels'
import './xp.css'
import './gamification.css'

const SPARK_COLORS = ['var(--accent)', 'var(--warning)', 'var(--accent-2)', 'var(--success)']

/** Comemoração ao subir de nível. Fecha com clique, Esc ou após alguns segundos. */
export default function LevelUpModal({ level, title, onClose }) {
  const next = nextTitle(level)
  useEffect(() => {
    const onKey = (e) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    const timer = setTimeout(onClose, 6000)
    return () => { window.removeEventListener('keydown', onKey); clearTimeout(timer) }
  }, [onClose])

  // Faíscas em posições fixas por nível (determinístico, sem Math.random no render)
  const sparks = useMemo(() => Array.from({ length: 14 }, (_, i) => {
    const angle = (i / 14) * Math.PI * 2 + level
    const dist = 90 + ((i * 37 + level * 13) % 60)
    return {
      dx: `${Math.round(Math.cos(angle) * dist)}px`,
      dy: `${Math.round(Math.sin(angle) * dist)}px`,
      color: SPARK_COLORS[i % SPARK_COLORS.length],
      delay: `${(i % 5) * 60}ms`,
    }
  }), [level])

  return (
    <div className="gm-levelup" onClick={onClose} role="presentation">
      <div
        className="gm-levelup__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gm-levelup-title"
        onClick={(e) => e.stopPropagation()}
      >
        {sparks.map((s, i) => (
          <span
            key={i}
            className="gm-levelup__spark"
            style={{ left: '50%', top: 74, background: s.color, '--dx': s.dx, '--dy': s.dy, animationDelay: s.delay }}
          />
        ))}
        <LevelBadge level={level} size={84} />
        <p style={{ margin: 0, fontSize: 12, fontWeight: 600, letterSpacing: '.12em', textTransform: 'uppercase', color: 'var(--warning)' }}>
          Subiu de nível!
        </p>
        <h2 id="gm-levelup-title" style={{ margin: '6px 0 4px', fontSize: 26, color: 'var(--fg-1)', fontFamily: 'var(--font-serif)' }}>
          Nível {level}
        </h2>
        <p style={{ margin: 0, fontSize: 14, color: 'var(--fg-3)', lineHeight: 1.5 }}>
          {isTitleUnlock(level) ? (
            <>Novo título desbloqueado: <strong style={{ color: 'var(--fg-1)' }}>{title}</strong>!</>
          ) : next ? (
            <>Continue assim! No nível {next.level} você vira <strong style={{ color: 'var(--fg-1)' }}>{next.title}</strong>.</>
          ) : (
            <>Você é <strong style={{ color: 'var(--fg-1)' }}>{title}</strong>. Lendário!</>
          )}
        </p>
        <button type="button" className="gm-btn gm-btn--primary" onClick={onClose} style={{ marginTop: 20, padding: '10px 22px', fontSize: 14 }}>
          Continuar
        </button>
      </div>
    </div>
  )
}

import { useGamification } from '../../hooks/useGamification'
import LevelBadge from './LevelBadge'
import './xp.css'

const fmt = (n) => n.toLocaleString('pt-BR')

/**
 * Nível + barra de XP do usuário logado.
 * variant="full" (Dashboard/Início) ou "compact" (sidebar).
 */
export default function XpBar({ variant = 'full' }) {
  const { levelProgress, levelTitle, xpToday, xpDailyCap } = useGamification()
  const { level, current, needed, toNext, total, pct } = levelProgress
  const compact = variant === 'compact'

  return (
    <div className={`gm-xp${compact ? ' gm-xp--compact' : ''}`}>
      <LevelBadge level={level} size={compact ? 30 : 44} title={levelTitle} />
      <div className="gm-xp__body">
        <div className="gm-xp__row">
          <span className="gm-xp__title">
            {compact ? `Nível ${level}` : `Nível ${level} · ${levelTitle}`}
          </span>
          <span className="gm-xp__nums">
            {compact ? `${fmt(current)}/${fmt(needed)}` : `${fmt(current)} / ${fmt(needed)} XP`}
          </span>
        </div>
        <div
          className="gm-xp__track"
          role="progressbar"
          aria-valuemin={0}
          aria-valuemax={needed}
          aria-valuenow={current}
          aria-label={`Progresso para o nível ${level + 1}`}
        >
          <div className="gm-xp__fill" style={{ width: `${Math.max(2, pct)}%` }} />
        </div>
        {!compact && (
          <div className="gm-xp__row" style={{ margin: '6px 0 0', flexWrap: 'wrap', rowGap: 2 }}>
            <span className="gm-xp__nums">Faltam {fmt(toNext)} XP para o nível {level + 1}</span>
            <span className="gm-xp__nums" title={`Teto diário: ${xpDailyCap} XP`}>
              Hoje +{fmt(xpToday)} · Total {fmt(total)}
            </span>
          </div>
        )}
      </div>
    </div>
  )
}

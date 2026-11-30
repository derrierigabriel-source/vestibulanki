import { Flame, Trophy } from 'lucide-react'
import './gamification.css'

/**
 * Indicador de streak: a chama acende quando o aluno concluiu uma tarefa hoje
 * (sessão de estudo até o fim ou simulado entregue).
 */
export default function StreakFlame({ streak, best, secured }) {
  const active = streak > 0
  const hint = secured
    ? 'Sequência garantida hoje'
    : active
      ? 'Conclua uma sessão ou simulado hoje para manter'
      : 'Conclua uma sessão ou simulado para começar'

  return (
    <div className={`gm-streak${secured ? ' is-active' : ''}`}>
      <div className="gm-streak__icon" aria-hidden="true">
        <Flame style={{ width: 22, height: 22 }} />
      </div>
      <div style={{ minWidth: 0 }}>
        <div className="gm-streak__value">
          {streak}
          <small>{streak === 1 ? 'dia' : 'dias'}</small>
        </div>
        <div className="gm-muted" style={{ marginTop: 4 }}>{hint}</div>
        <div className="gm-muted" style={{ marginTop: 2, display: 'flex', alignItems: 'center', gap: 4 }}>
          <Trophy style={{ width: 11, height: 11 }} /> Recorde: {best} {best === 1 ? 'dia' : 'dias'}
        </div>
      </div>
    </div>
  )
}

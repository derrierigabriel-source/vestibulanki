import { useSyncExternalStore } from 'react'
import { CalendarDays } from 'lucide-react'
import { useGamification } from '../../hooks/useGamification'
import { useStudyDays } from '../../hooks/useStudyDays'
import { weekdayOfKey, dayKeyToDate } from '../../gamification/time'
import './gamification.css'

const WEEKDAY_LABELS = ['D', 'S', 'T', 'Q', 'Q', 'S', 'S']

// Desktop mostra ~6 meses; celular (375px) mostra ~3,5 meses sem rolagem.
const WIDE_QUERY = '(min-width: 900px)'
const subscribeWide = (cb) => {
  const mq = window.matchMedia(WIDE_QUERY)
  mq.addEventListener('change', cb)
  return () => mq.removeEventListener('change', cb)
}
const getWide = () => window.matchMedia(WIDE_QUERY).matches

function levelFor(day, fallbackGoal) {
  if (!day.studied) return 0
  const goal = day.goal || fallbackGoal
  if (day.cards === 0) return 1 // só simulado ou sessão sem cards
  const ratio = day.cards / goal
  if (ratio >= 1) return 4
  if (ratio >= 0.6) return 3
  if (ratio >= 0.3) return 2
  return 1
}

function describe(day) {
  const label = dayKeyToDate(day.key).toLocaleDateString('pt-BR', {
    weekday: 'short', day: '2-digit', month: '2-digit', timeZone: 'UTC',
  })
  if (!day.studied) return `${label} · sem estudo`
  const parts = [`${day.cards} ${day.cards === 1 ? 'card' : 'cards'}`]
  if (day.simulations) parts.push(`${day.simulations} simulado${day.simulations > 1 ? 's' : ''}`)
  if (day.streakDay) parts.push('conta para o streak')
  if (day.goalMet) parts.push('meta batida')
  return `${label} · ${parts.join(' · ')}`
}

/**
 * Calendário de dias estudados (estilo heatmap), em colunas de semanas
 * começando no domingo. Intensidade = cards em relação à meta do dia.
 */
export default function StreakCalendar({ weeks: weeksProp, cellSize: cellProp }) {
  const { todayKey, dailyGoal } = useGamification()
  const wide = useSyncExternalStore(subscribeWide, getWide, () => false)
  const weeks = weeksProp ?? (wide ? 30 : 15)
  const cellSize = cellProp ?? (wide ? 15 : 13)
  const count = (weeks - 1) * 7 + weekdayOfKey(todayKey) + 1
  const { days, loading, error } = useStudyDays(count)

  const studiedCount = days.filter((d) => d.studied).length
  const goalCount = days.filter((d) => d.goalMet).length
  const trailing = 6 - weekdayOfKey(todayKey)

  return (
    <div className="gm-card">
      <div className="gm-card__head">
        <h3 className="gm-card__title">
          <CalendarDays style={{ width: 15, height: 15, color: 'var(--fg-3)' }} />
          Dias estudados
        </h3>
        <span className="gm-muted">
          {loading
            ? 'Carregando…'
            : `${studiedCount} ${studiedCount === 1 ? 'dia' : 'dias'} · ${goalCount} ${goalCount === 1 ? 'meta batida' : 'metas batidas'}`}
        </span>
      </div>

      {error ? (
        <p className="gm-muted" style={{ margin: 0 }}>Não foi possível carregar o histórico.</p>
      ) : (
        <div className="gm-cal" style={{ '--gm-cell': `${cellSize}px`, opacity: loading ? 0.5 : 1 }}>
          <div className="gm-cal__labels" aria-hidden="true">
            {WEEKDAY_LABELS.map((l, i) => <span key={i}>{i % 2 === 1 ? l : ''}</span>)}
          </div>
          <div className="gm-cal__grid" role="list" aria-label="Calendário de dias estudados">
            {days.map((day) => (
              <div
                key={day.key}
                role="listitem"
                className={`gm-cal__cell${day.goalMet ? ' is-goal' : ''}${day.streakDay ? ' is-streak' : ''}${day.key === todayKey ? ' is-today' : ''}`}
                data-level={levelFor(day, dailyGoal)}
                title={describe(day)}
                aria-label={describe(day)}
              />
            ))}
            {Array.from({ length: trailing }, (_, i) => (
              <div key={`f${i}`} className="gm-cal__cell is-future" aria-hidden="true" />
            ))}
          </div>
        </div>
      )}

      <div className="gm-cal__legend" style={{ '--gm-cell': '10px' }}>
        <span>Menos</span>
        {[0, 1, 2, 3, 4].map((l) => <span key={l} className="gm-cal__cell" data-level={l} />)}
        <span>Mais</span>
        <span style={{ marginLeft: 10, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <span className="gm-cal__cell is-goal" /> Meta batida
        </span>
        <span style={{ marginLeft: 10, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
          <span className="gm-cal__cell is-streak" data-level={2} /> Conta para o streak
        </span>
      </div>
    </div>
  )
}

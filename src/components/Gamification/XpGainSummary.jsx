import { Zap } from 'lucide-react'
import './xp.css'

// Rótulos por tipo de evento e por parcela do breakdown
const ROWS = {
  card: { _: 'Cards revisados' },
  session: { completion: 'Sessão concluída', highIce: 'Bônus ICE ≥ 80%' },
  simulation: { answered: 'Questões respondidas', correct: 'Bônus por acertos', completion: 'Simulado concluído' },
  goal: { _: 'Meta diária batida' },
}

/** Agrupa os eventos em linhas legíveis, respeitando o teto diário já aplicado. */
function toRows(events) {
  const rows = new Map()
  const add = (label, amount) => { if (amount > 0) rows.set(label, (rows.get(label) || 0) + amount) }

  for (const e of events) {
    const labels = ROWS[e.type] || { _: e.type }
    const parts = Object.entries(e.breakdown || {}).filter(([k, v]) => labels[k] && v > 0)
    const partsSum = parts.reduce((s, [, v]) => s + v, 0)
    if (parts.length > 0 && partsSum === e.amount) {
      for (const [k, v] of parts) add(labels[k], v)
    } else {
      // Sem detalhamento (ou cortado pelo teto diário): uma linha só
      add(labels._ || Object.values(labels)[0], e.amount)
    }
  }
  return [...rows.entries()]
}

/**
 * XP ganho numa atividade (sessão de estudo ou simulado).
 * `events` = [{ type, amount, breakdown }] já com o teto diário aplicado.
 */
export default function XpGainSummary({ events = [], pending = false, note }) {
  const rows = toRows(events)
  const total = events.reduce((s, e) => s + e.amount, 0)

  return (
    <div className="gm-gain">
      <p style={{ margin: '0 0 6px', fontSize: 12, fontWeight: 600, color: 'var(--fg-2)', display: 'flex', alignItems: 'center', gap: 6 }}>
        <Zap style={{ width: 14, height: 14, color: 'var(--warning)' }} /> XP ganho
      </p>
      <div className="gm-gain__total" key={total}>{pending ? '…' : `+${total} XP`}</div>
      {!pending && rows.length > 0 && (
        <ul className="gm-gain__list">
          {rows.map(([label, amount]) => (
            <li key={label}>
              <span>{label}</span>
              <strong>+{amount}</strong>
            </li>
          ))}
        </ul>
      )}
      {!pending && total === 0 && (
        <p style={{ margin: '8px 0 0', fontSize: 12, color: 'var(--fg-3)' }}>
          Você já atingiu o teto de XP de hoje. Seu estudo continua contando para a meta e o streak!
        </p>
      )}
      {!pending && note && (
        <p style={{ margin: '10px 0 0', fontSize: 11, color: 'var(--fg-3)', lineHeight: 1.4 }}>{note}</p>
      )}
    </div>
  )
}

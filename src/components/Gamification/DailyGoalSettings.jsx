import { useState } from 'react'
import { Target, X } from 'lucide-react'
import { DAILY_GOAL_PRESETS, MAX_DAILY_GOAL, MIN_DAILY_GOAL, normalizeDailyGoal } from '../../gamification/days'
import './gamification.css'

/** Modal para configurar a meta diária de cards. */
export default function DailyGoalSettings({ currentGoal, onSave, onClose }) {
  const [value, setValue] = useState(String(currentGoal))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState(null)

  const parsed = Number(value)
  const valid = Number.isInteger(parsed) && parsed >= MIN_DAILY_GOAL && parsed <= MAX_DAILY_GOAL

  const handleSave = async () => {
    if (!valid) return
    setSaving(true)
    setError(null)
    try {
      await onSave(normalizeDailyGoal(parsed))
      onClose()
    } catch (err) {
      console.error(err)
      setError('Não foi possível salvar a meta. Tente novamente.')
      setSaving(false)
    }
  }

  return (
    <div className="gm-modal" onClick={onClose} role="presentation">
      <div
        className="gm-modal__panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="gm-goal-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <h2 id="gm-goal-title" className="gm-card__title" style={{ fontSize: 16, color: 'var(--fg-1)' }}>
            <Target style={{ width: 16, height: 16, color: 'var(--accent)' }} /> Meta diária
          </h2>
          <button type="button" className="gm-btn" onClick={onClose} aria-label="Fechar">
            <X style={{ width: 14, height: 14 }} />
          </button>
        </div>
        <p className="gm-muted" style={{ margin: '8px 0 0', lineHeight: 1.5 }}>
          Quantos cards você quer revisar por dia? A nova meta vale a partir da próxima atividade.
        </p>

        <div className="gm-presets">
          {DAILY_GOAL_PRESETS.map((preset) => (
            <button
              key={preset}
              type="button"
              className={`gm-preset${parsed === preset ? ' is-selected' : ''}`}
              onClick={() => setValue(String(preset))}
            >
              {preset}
            </button>
          ))}
        </div>

        <label className="gm-muted" htmlFor="gm-goal-input">Ou defina um valor (de {MIN_DAILY_GOAL} a {MAX_DAILY_GOAL})</label>
        <input
          id="gm-goal-input"
          className="gm-input"
          type="number"
          inputMode="numeric"
          min={MIN_DAILY_GOAL}
          max={MAX_DAILY_GOAL}
          step={1}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          style={{ marginTop: 6 }}
        />
        {!valid && value !== '' && (
          <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--danger)' }}>
            Use um número inteiro entre {MIN_DAILY_GOAL} e {MAX_DAILY_GOAL}.
          </p>
        )}
        {error && <p style={{ margin: '6px 0 0', fontSize: 12, color: 'var(--danger)' }}>{error}</p>}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
          <button type="button" className="gm-btn" onClick={onClose}>Cancelar</button>
          <button type="button" className="gm-btn gm-btn--primary" onClick={handleSave} disabled={!valid || saving}>
            {saving ? 'Salvando…' : 'Salvar meta'}
          </button>
        </div>
      </div>
    </div>
  )
}

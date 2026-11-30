import { useState, useEffect, useMemo } from 'react'
import { GraduationCap, Clock, Hash, ChevronRight, ChevronLeft, Check, Layers, Info } from 'lucide-react'
import { useAuth } from '../../context/AuthContext'
import { getDecks } from '../../services/deckService'
import { getCards } from '../../services/cardService'
import { EXAM_LIST, getExam, proportionalTime, pickSectionCards, examsLabel } from '../../vestibular/exams'
import './vestibular.css'

const PRESETS = [60, 120, 180, 240, 300]

const fmtMinutes = (sec) => {
  const m = Math.round(sec / 60)
  const h = Math.floor(m / 60)
  const rest = m % 60
  if (!h) return `${m}min`
  return rest ? `${h}h${String(rest).padStart(2, '0')}` : `${h}h`
}

export default function VestibularConfig({ onStart }) {
  const { user } = useAuth()
  const [decks, setDecks] = useState([])
  const [deckInfo, setDeckInfo] = useState({})
  const [loading, setLoading] = useState(true)

  const [step, setStep] = useState('pick') // 'pick' | 'setup'
  const [examIds, setExamIds] = useState(['ufpr'])
  // { [examId]: { [deckId]: count } }
  const [selection, setSelection] = useState({})
  const [timeMode, setTimeMode] = useState('auto') // 'auto' | minutos (number)

  useEffect(() => {
    const load = async () => {
      const data = await getDecks(user.uid)
      setDecks(data)
      const info = {}
      for (const d of data) {
        const cards = await getCards(user.uid, d.id)
        const multiple = cards.filter((c) => c.type === 'multiple')
        info[d.id] = { multipleCount: multiple.length, multiple }
      }
      setDeckInfo(info)
      setLoading(false)
    }
    load()
  }, [user.uid])

  const toggleExam = (id) => {
    setExamIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))
  }

  // Questões de um baralho já usadas por outras seções (a mesma questão não se repete)
  const usedElsewhere = (examId, deckId) =>
    examIds.reduce((sum, id) => (id === examId ? sum : sum + (selection[id]?.[deckId] || 0)), 0)

  const maxFor = (examId, deckId) =>
    Math.max(0, (deckInfo[deckId]?.multipleCount || 0) - usedElsewhere(examId, deckId))

  const toggleDeck = (examId, deckId) => {
    setSelection((prev) => {
      const sec = { ...(prev[examId] || {}) }
      if (sec[deckId] !== undefined) delete sec[deckId]
      else {
        const max = maxFor(examId, deckId)
        if (max <= 0) return prev
        sec[deckId] = Math.min(examIds.length > 1 ? 5 : 10, max)
      }
      return { ...prev, [examId]: sec }
    })
  }

  const setCount = (examId, deckId, val) => {
    const max = maxFor(examId, deckId)
    const n = Math.max(1, Math.min(max, Number(val) || 1))
    setSelection((prev) => ({ ...prev, [examId]: { ...(prev[examId] || {}), [deckId]: n } }))
  }

  const sections = useMemo(() => examIds.map((examId) => {
    const sel = selection[examId] || {}
    const list = Object.entries(sel).map(([deckId, count]) => ({ deckId, count }))
    return { examId, decks: list, questions: list.reduce((s, d) => s + d.count, 0) }
  }), [examIds, selection])

  const totalQuestions = sections.reduce((s, x) => s + x.questions, 0)
  const autoTime = proportionalTime(sections)
  const timeLimit = timeMode === 'auto' ? autoTime : timeMode * 60
  const emptySection = sections.find((s) => s.questions === 0)
  const canStart = totalQuestions > 0 && !emptySection && timeLimit > 0

  const handleStart = () => {
    if (!canStart) return
    const cardsByDeck = Object.fromEntries(Object.entries(deckInfo).map(([id, i]) => [id, i.multiple]))
    const picked = pickSectionCards(sections, cardsByDeck)
    const deckById = Object.fromEntries(decks.map((d) => [d.id, d]))
    onStart({
      exams: examIds,
      sections: picked.map((s) => ({
        examId: s.examId,
        decks: s.decks.map((d) => ({ deck: deckById[d.deckId], cards: d.cards })),
      })),
      timeLimit,
      timeMode: timeMode === 'auto' ? 'proportional' : 'fixed',
    })
  }

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '80px 0' }}>
        <div style={{
          width: 32, height: 32, borderRadius: '50%',
          border: '3px solid var(--border-strong)',
          borderTopColor: 'var(--accent)',
          animation: 'spin 0.7s linear infinite',
        }} />
        <style>{`@keyframes spin{to{transform:rotate(360deg)}}`}</style>
      </div>
    )
  }

  const combined = examIds.length > 1

  // ─── Passo 1: escolha do(s) vestibular(es) ─────────────────────────────────
  if (step === 'pick') {
    return (
      <div className="vx-wrap">
        <div className="vx-steps" aria-label="Etapas">
          <span className="is-active">1. Vestibular</span>
          <ChevronRight style={{ width: 12, height: 12 }} />
          <span>2. Matérias e tempo</span>
        </div>

        <h2 className="vx-title">Qual vestibular você quer treinar?</h2>
        <p className="vx-sub">Escolha um ou combine dois ou mais em um único simulado. Cada parte segue a regra do seu vestibular.</p>

        <div className="vx-exams">
          {EXAM_LIST.map((exam) => {
            const sel = examIds.includes(exam.id)
            const order = examIds.indexOf(exam.id)
            return (
              <button
                key={exam.id}
                type="button"
                onClick={() => toggleExam(exam.id)}
                className={`vx-exam${sel ? ' is-sel' : ''}`}
                style={{ '--vx-color': exam.color }}
                aria-pressed={sel}
              >
                <span className="vx-exam__check">
                  {sel ? (combined ? order + 1 : <Check style={{ width: 12, height: 12 }} />) : null}
                </span>
                <span className="vx-exam__name">{exam.name}</span>
                <span className="vx-exam__full">{exam.fullName}</span>
                <span className="vx-exam__tag">{exam.tagline}</span>
                <ul className="vx-exam__rules">
                  {exam.rules.slice(0, 3).map((r) => <li key={r}>{r}</li>)}
                </ul>
              </button>
            )
          })}
        </div>

        <div className="vx-summary">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            {combined
              ? <Layers style={{ width: 18, height: 18, color: 'var(--accent)', flexShrink: 0 }} />
              : <GraduationCap style={{ width: 18, height: 18, color: 'var(--accent)', flexShrink: 0 }} />}
            <div style={{ minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--fg-4)' }}>
                {examIds.length === 0 ? 'Nenhum selecionado' : combined ? 'Simulado combinado' : 'Simulado'}
              </p>
              <p style={{ margin: '2px 0 0', fontSize: 15, fontWeight: 700, color: 'var(--fg-1)' }}>
                {examIds.length ? examsLabel(examIds) : 'Escolha ao menos um'}
              </p>
            </div>
          </div>
        </div>

        <button
          onClick={() => setStep('setup')}
          disabled={examIds.length === 0}
          className="btn-primary vx-cta"
          style={{ opacity: examIds.length === 0 ? 0.4 : 1, cursor: examIds.length === 0 ? 'not-allowed' : 'pointer' }}
        >
          Continuar <ChevronRight style={{ width: 16, height: 16 }} />
        </button>
      </div>
    )
  }

  // ─── Passo 2: matérias por vestibular + tempo ──────────────────────────────
  return (
    <div className="vx-wrap">
      <div className="vx-steps" aria-label="Etapas">
        <button type="button" onClick={() => setStep('pick')}>1. Vestibular</button>
        <ChevronRight style={{ width: 12, height: 12 }} />
        <span className="is-active">2. Matérias e tempo</span>
      </div>

      <h2 className="vx-title">{combined ? `Monte o simulado ${examsLabel(examIds)}` : `Simulado ${getExam(examIds[0]).name}`}</h2>
      <p className="vx-sub">
        {combined
          ? 'Escolha as matérias de cada parte. Uma mesma questão nunca aparece em duas partes.'
          : 'Escolha as matérias e a quantidade de questões de múltipla escolha.'}
      </p>

      {sections.map((section, idx) => {
        const exam = getExam(section.examId)
        const sel = selection[exam.id] || {}
        return (
          <section key={exam.id} className="vx-section" style={{ '--vx-color': exam.color }}>
            <header className="vx-section__head">
              <span className="vx-badge">{combined ? `Parte ${idx + 1} · ` : ''}{exam.name}</span>
              <span style={{ fontSize: 12, color: 'var(--fg-4)', marginLeft: 'auto' }}>
                {section.questions} {section.questions === 1 ? 'questão' : 'questões'}
              </span>
            </header>
            <div className="vx-chips">
              {exam.rules.map((r) => <span key={r}>{r}</span>)}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, margin: '12px 0 8px' }}>
              <Hash style={{ width: 13, height: 13, color: 'var(--fg-4)' }} />
              <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--fg-2)' }}>Matérias</span>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {decks.map((deck) => {
                const isSel = sel[deck.id] !== undefined
                const max = maxFor(exam.id, deck.id)
                const disabled = !isSel && max === 0
                const total = deckInfo[deck.id]?.multipleCount || 0
                return (
                  <div
                    key={deck.id}
                    onClick={() => !disabled && toggleDeck(exam.id, deck.id)}
                    className={`vx-deck${isSel ? ' is-sel' : ''}${disabled ? ' is-off' : ''}`}
                  >
                    <div style={{ width: 10, height: 10, borderRadius: 99, background: deck.color, flexShrink: 0 }} />
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <p className="vx-deck__name">{deck.name}</p>
                      <p style={{ margin: 0, fontSize: 11, color: 'var(--fg-4)' }}>
                        {total === 0
                          ? 'Sem questões de múltipla escolha'
                          : max < total && !isSel
                            ? `${max} de ${total} livres (o resto está em outra parte)`
                            : `${total} questões disponíveis`}
                      </p>
                    </div>
                    {isSel && (
                      <input
                        type="number"
                        aria-label={`Questões de ${deck.name} no ${exam.name}`}
                        value={sel[deck.id]}
                        onChange={(e) => setCount(exam.id, deck.id, e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        min={1} max={max}
                        className="vx-count"
                      />
                    )}
                  </div>
                )
              })}
            </div>
          </section>
        )
      })}

      {/* Tempo */}
      <section className="vx-section">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 12 }}>
          <Clock style={{ width: 14, height: 14, color: 'var(--fg-4)' }} />
          <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--fg-2)' }}>Tempo total</span>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <button type="button" onClick={() => setTimeMode('auto')} className={`vx-pill${timeMode === 'auto' ? ' is-sel' : ''}`}>
            Proporcional{autoTime > 0 ? ` · ${fmtMinutes(autoTime)}` : ''}
          </button>
          {PRESETS.map((t) => (
            <button key={t} type="button" onClick={() => setTimeMode(t)} className={`vx-pill${timeMode === t ? ' is-sel' : ''}`}>
              {t / 60}h
            </button>
          ))}
        </div>
        <p style={{ margin: '10px 0 0', fontSize: 11, color: 'var(--fg-4)', display: 'flex', gap: 6 }}>
          <Info style={{ width: 12, height: 12, flexShrink: 0, marginTop: 1 }} />
          O tempo proporcional segue o ritmo de cada vestibular ({examIds.map((id) => `${getExam(id).name} ${getExam(id).minutesPerQuestion.toLocaleString('pt-BR')} min/questão`).join(' · ')}).
        </p>
      </section>

      {/* Resumo */}
      <div className="vx-summary">
        <div>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--fg-4)' }}>{combined ? 'Simulado combinado' : 'Total'}</p>
          <p style={{ margin: '2px 0 0', fontSize: 18, fontWeight: 700, color: 'var(--fg-1)' }}>
            {totalQuestions} questões · {timeLimit > 0 ? fmtMinutes(timeLimit) : 'sem tempo definido'}
          </p>
        </div>
        {combined && (
          <div style={{ textAlign: 'right', fontSize: 11, lineHeight: 1.7, color: 'var(--fg-3)' }}>
            {sections.map((s) => (
              <p key={s.examId} style={{ margin: 0 }}>{getExam(s.examId).name}: {s.questions}</p>
            ))}
          </div>
        )}
      </div>

      {emptySection && totalQuestions > 0 && (
        <p style={{ margin: '0 0 10px', fontSize: 12, color: 'var(--warning)' }}>
          Escolha pelo menos uma matéria para {getExam(emptySection.examId).name}.
        </p>
      )}

      <div style={{ display: 'flex', gap: 10 }}>
        <button type="button" onClick={() => setStep('pick')} className="vx-back">
          <ChevronLeft style={{ width: 16, height: 16 }} /> Voltar
        </button>
        <button
          onClick={handleStart}
          disabled={!canStart}
          className="btn-primary vx-cta"
          style={{ flex: 1, opacity: canStart ? 1 : 0.4, cursor: canStart ? 'pointer' : 'not-allowed' }}
        >
          Iniciar simulado <ChevronRight style={{ width: 16, height: 16 }} />
        </button>
      </div>
    </div>
  )
}

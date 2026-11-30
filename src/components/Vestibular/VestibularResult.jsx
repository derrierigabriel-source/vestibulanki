import { useState, useMemo } from 'react'
import { Trophy, RotateCcw, Home, ChevronDown, ChevronUp, CheckCircle, XCircle, Minus, TrendingUp, TrendingDown, Info } from 'lucide-react'

import XpGainSummary from '../Gamification/XpGainSummary'
import { getExam, scoreSimulation, questionPointsLabel, examsLabel } from '../../vestibular/exams'
import './vestibular.css'

const LETTER = ['A', 'B', 'C', 'D']

function formatDuration(seconds) {
  const h = Math.floor(seconds / 3600)
  const m = Math.floor((seconds % 3600) / 60)
  return h > 0 ? `${h}h ${m}min` : `${m}min`
}

const fmtPts = (n) => n.toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export default function VestibularResult({ examData, xpEvents, onRetry, onHome }) {
  const { results, duration } = examData
  const [expanded, setExpanded] = useState(null)

  const sections = useMemo(() => scoreSimulation(examData.sections, examData.results), [examData])
  const combined = sections.length > 1
  const examIds = sections.map((s) => s.examId)

  const correctCount = results.filter((r) => r.correct).length
  const wrongCount = results.filter((r) => r.wrong).length
  const blankCount = results.filter((r) => r.blank).length
  const allPassed = sections.every((s) => s.passed)

  // Melhor e pior matéria (por % de acerto), considerando todas as partes
  const ranking = sections
    .flatMap((s) => s.byDeck.map((d) => ({ ...d, examId: s.examId })))
    .filter((d) => d.total > 0)
    .sort((a, b) => b.pct - a.pct)
  const best = ranking[0]
  const worst = ranking.length > 1 ? ranking[ranking.length - 1] : null

  const trophyBg = allPassed ? 'var(--success-soft)' : 'var(--warning-soft)'
  const trophyColor = allPassed ? 'var(--success)' : 'var(--warning)'

  return (
    <div style={{ maxWidth: 640, margin: '0 auto', width: '100%' }}>
      {/* Header */}
      <div style={{ textAlign: 'center', marginBottom: 24 }}>
        <div style={{
          display: 'inline-flex', alignItems: 'center', justifyContent: 'center',
          width: 72, height: 72, borderRadius: '50%',
          background: trophyBg, marginBottom: 14,
        }}>
          <Trophy style={{ width: 34, height: 34, color: trophyColor }} />
        </div>
        <h2 style={{ margin: '0 0 4px', fontSize: 22, fontWeight: 700, color: 'var(--fg-1)', fontFamily: 'var(--font-serif)' }}>
          {combined ? 'Resultado do simulado combinado' : `Resultado do simulado ${getExam(examIds[0]).name}`}
        </h2>
        <p style={{ margin: 0, fontSize: 13, color: 'var(--fg-4)' }}>
          {combined ? `${examsLabel(examIds)} · ` : ''}Tempo: {formatDuration(duration)}
        </p>
      </div>

      {/* XP ganho (gamificação) */}
      <div style={{ marginBottom: 16 }}>
        <XpGainSummary
          events={xpEvents || []}
          pending={xpEvents == null}
          note="Simulados com 5 ou mais questões respondidas rendem +10 XP de conclusão."
        />
      </div>

      {/* Placar por vestibular */}
      <div className="vx-result-grid">
        {sections.map((s) => {
          const exam = getExam(s.examId)
          const cutoffText = s.examId === 'enem'
            ? `Referência: ${s.cutoffScaled}`
            : `Referência: ${fmtPts(s.cutoff)} de ${s.maxPoints}`
          return (
            <div key={s.examId} className="vx-score" style={{ '--vx-color': exam.color }}>
              <p style={{ margin: '0 0 8px', fontSize: 12, color: 'var(--fg-4)' }}>
                <strong style={{ color: exam.color }}>{exam.name}</strong>
                {s.examId === 'enem' ? ' · nota estimada' : ' · pontuação'}
              </p>
              <div className="vx-score__value">{s.examId === 'enem' ? s.scaled : fmtPts(s.points)}</div>
              <p style={{ margin: '6px 0 0', fontSize: 11, color: 'var(--fg-4)' }}>
                {s.examId === 'enem' ? `${s.correct}/${s.total} acertos` : `de ${s.maxPoints} pontos · ${s.correct}/${s.total} acertos`}
              </p>
              <span className={`vx-status ${s.passed ? 'is-ok' : 'is-low'}`}>
                {s.passed
                  ? (s.examId === 'fuvest' ? '✓ Iria para a 2ª fase' : '✓ Acima da nota de corte')
                  : (s.examId === 'ita' && s.failedSubjects.length ? '✕ Abaixo do mínimo em matéria' : '↓ Abaixo da nota de corte')}
              </span>
              <p style={{ margin: '8px 0 0', fontSize: 11, color: 'var(--fg-4)' }}>{cutoffText} (ilustrativa)</p>
              {s.notes.map((n) => (
                <p key={n} style={{ margin: '8px 0 0', fontSize: 11, color: 'var(--warning)', textAlign: 'left', display: 'flex', gap: 6 }}>
                  <Info style={{ width: 12, height: 12, flexShrink: 0, marginTop: 1 }} /> {n}
                </p>
              ))}
            </div>
          )
        })}
      </div>

      {/* Quick stats */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 10, marginBottom: 12 }}>
        {[
          { icon: <CheckCircle style={{ width: 18, height: 18, color: 'var(--success)' }} />, val: correctCount, label: 'Acertos', bg: 'var(--success-soft)', color: 'var(--success)' },
          { icon: <XCircle style={{ width: 18, height: 18, color: 'var(--danger)' }} />, val: wrongCount, label: 'Erros', bg: 'var(--danger-soft)', color: 'var(--danger)' },
          { icon: <Minus style={{ width: 18, height: 18, color: 'var(--fg-4)' }} />, val: blankCount, label: 'Em branco', bg: 'var(--surface-2)', color: 'var(--fg-3)' },
        ].map(({ icon, val, label, bg, color }) => (
          <div key={label} style={{ background: bg, borderRadius: 'var(--r-xl)', padding: '14px 10px', textAlign: 'center' }}>
            <div style={{ display: 'flex', justifyContent: 'center', marginBottom: 4 }}>{icon}</div>
            <div style={{ fontSize: 24, fontWeight: 700, color, lineHeight: 1 }}>{val}</div>
            <p style={{ margin: '4px 0 0', fontSize: 11, color: 'var(--fg-4)' }}>{label}</p>
          </div>
        ))}
      </div>

      {/* Melhor e pior matéria */}
      {best && worst && best.pct !== worst.pct && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2,minmax(0,1fr))', gap: 10, marginBottom: 12 }}>
          {[
            { d: best, label: 'Melhor matéria', icon: <TrendingUp style={{ width: 14, height: 14 }} />, color: 'var(--success)' },
            { d: worst, label: 'Precisa de atenção', icon: <TrendingDown style={{ width: 14, height: 14 }} />, color: 'var(--danger)' },
          ].map(({ d, label, icon, color }) => (
            <div key={label} style={{ background: 'var(--surface)', border: '1px solid var(--border-strong)', borderRadius: 'var(--r-xl)', padding: '12px 14px', minWidth: 0 }}>
              <p style={{ margin: 0, fontSize: 11, color, display: 'flex', alignItems: 'center', gap: 5, fontWeight: 600 }}>{icon}{label}</p>
              <p style={{ margin: '4px 0 0', fontSize: 13, fontWeight: 600, color: 'var(--fg-1)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                {d.deckName}{combined ? ` (${getExam(d.examId).name})` : ''}
              </p>
              <p style={{ margin: '2px 0 0', fontSize: 11, color: 'var(--fg-4)' }}>{d.pct}% de acerto · {d.correct}/{d.total}</p>
            </div>
          ))}
        </div>
      )}

      {/* Gabarito por vestibular e matéria */}
      {sections.map((s) => {
        const exam = getExam(s.examId)
        return (
          <div key={s.examId} style={{
            background: 'var(--surface)', border: '1px solid var(--border-strong)',
            borderRadius: 'var(--r-xl)', overflow: 'hidden', marginBottom: 12,
          }}>
            <div style={{ padding: '12px 20px', borderBottom: '1px solid var(--border-subtle)', display: 'flex', alignItems: 'center', gap: 8 }}>
              {combined && <span className="vx-badge" style={{ '--vx-color': exam.color, fontSize: 11, padding: '2px 8px' }}>{exam.name}</span>}
              <span style={{ fontSize: 13, fontWeight: 600, color: 'var(--fg-2)' }}>Por matéria</span>
            </div>
            {s.byDeck.map((d, idx) => {
              const key = `${s.examId}:${d.deckId}`
              const deckColor = d.results[0]?.question?.deckColor
              const failed = s.failedSubjects.includes(d.deckName)
              return (
                <div key={key} style={{ borderBottom: idx < s.byDeck.length - 1 ? '1px solid var(--border-subtle)' : 'none' }}>
                  <button
                    onClick={() => setExpanded(expanded === key ? null : key)}
                    style={{
                      width: '100%', display: 'flex', alignItems: 'center', gap: 12,
                      padding: '12px 20px', border: 'none', background: 'transparent', cursor: 'pointer',
                      textAlign: 'left',
                    }}
                  >
                    <div style={{ width: 10, height: 10, borderRadius: 99, background: deckColor || exam.color, flexShrink: 0 }} />
                    <span style={{ flex: 1, minWidth: 0, fontSize: 13, fontWeight: 500, color: 'var(--fg-2)' }}>
                      {d.deckName}
                      {failed && <span style={{ marginLeft: 6, fontSize: 11, color: 'var(--danger)' }}>abaixo do mínimo</span>}
                    </span>
                    <span style={{ fontSize: 14, fontWeight: 700, color: 'var(--fg-1)' }}>
                      {s.examId === 'enem' ? `${d.pct}%` : fmtPts(d.points)}
                    </span>
                    <span style={{ fontSize: 11, color: 'var(--fg-4)', minWidth: 40, textAlign: 'right' }}>{d.correct}/{d.total}</span>
                    {expanded === key
                      ? <ChevronUp style={{ width: 14, height: 14, color: 'var(--fg-4)', flexShrink: 0 }} />
                      : <ChevronDown style={{ width: 14, height: 14, color: 'var(--fg-4)', flexShrink: 0 }} />}
                  </button>

                  {expanded === key && (
                    <div style={{ padding: '0 20px 12px' }}>
                      {d.results.map((r, i) => (
                        <div key={i} style={{
                          display: 'flex', alignItems: 'flex-start', gap: 10,
                          padding: '10px 0',
                          borderTop: '1px solid var(--border-subtle)',
                        }}>
                          <span style={{ flexShrink: 0, marginTop: 1, color: r.correct ? 'var(--success)' : r.wrong ? 'var(--danger)' : 'var(--fg-4)' }}>
                            {r.correct
                              ? <CheckCircle style={{ width: 14, height: 14 }} />
                              : r.wrong ? <XCircle style={{ width: 14, height: 14 }} />
                              : <Minus style={{ width: 14, height: 14 }} />}
                          </span>
                          <div style={{ flex: 1, minWidth: 0 }}>
                            <p style={{ margin: 0, fontSize: 12, color: 'var(--fg-3)', lineHeight: 1.5 }}>{r.question.front}</p>
                            {!r.correct && (
                              <>
                                <p style={{ margin: '4px 0 0', fontSize: 12, color: 'var(--success)' }}>
                                  ✓ {LETTER[r.question.correctOption]}) {r.question.options?.[r.question.correctOption]}
                                </p>
                                {r.wrong && (
                                  <p style={{ margin: '3px 0 0', fontSize: 11, color: 'var(--fg-4)', fontStyle: 'italic' }}>{r.question.back}</p>
                                )}
                              </>
                            )}
                          </div>
                          <span style={{ fontSize: 11, fontWeight: 700, flexShrink: 0, color: r.correct ? 'var(--success)' : r.wrong ? 'var(--danger)' : 'var(--fg-4)' }}>
                            {questionPointsLabel(s.examId, r)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            })}
          </div>
        )
      })}

      {/* Actions */}
      <div style={{ display: 'flex', gap: 10 }}>
        <button
          onClick={onHome}
          style={{
            flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8,
            padding: '11px', borderRadius: 'var(--r-lg)',
            border: '1px solid var(--border-strong)',
            background: 'transparent', color: 'var(--fg-2)',
            fontWeight: 500, fontSize: 14, cursor: 'pointer',
          }}
        >
          <Home style={{ width: 15, height: 15 }} /> Início
        </button>
        <button
          onClick={onRetry}
          className="btn-primary"
          style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, padding: '11px' }}
        >
          <RotateCcw style={{ width: 15, height: 15 }} /> Novo simulado
        </button>
      </div>
    </div>
  )
}

import { useState } from 'react'
import { useGamification } from '../hooks/useGamification'
import VestibularConfig from '../components/Vestibular/VestibularConfig'
import VestibularExam from '../components/Vestibular/VestibularExam'
import VestibularResult from '../components/Vestibular/VestibularResult'
import { GraduationCap } from 'lucide-react'
import { scoreSimulation } from '../vestibular/exams'

export default function Vestibular() {
  const { recordSimulation, newSimulationId } = useGamification()
  const [phase, setPhase] = useState('config') // 'config' | 'exam' | 'result'
  const [examConfig, setExamConfig] = useState(null)
  const [examData, setExamData] = useState(null)
  // ID gerado no início do simulado: impede que o mesmo simulado seja salvo duas vezes
  const [simulationId, setSimulationId] = useState(null)
  const [xpEvents, setXpEvents] = useState(null)

  const handleStart = (config) => {
    setExamConfig(config)
    setSimulationId(newSimulationId())
    setXpEvents(null)
    setPhase('exam')
  }

  const handleFinish = async (data) => {
    setExamData(data)
    setPhase('result')

    // Salva o simulado: placar total, por vestibular e por matéria
    const scored = scoreSimulation(data.sections, data.results)
    const scoreByDeck = {}
    const scoreByExam = {}
    scored.forEach((s) => {
      scoreByExam[s.examId] = {
        score: s.points,
        maxScore: s.maxPoints,
        correct: s.correct,
        total: s.total,
        passed: !!s.passed,
        ...(s.scaled != null ? { scaled: s.scaled } : {}),
      }
      s.byDeck.forEach((d) => {
        const prev = scoreByDeck[d.deckId]
        scoreByDeck[d.deckId] = { deckName: d.deckName, score: Math.round(((prev?.score || 0) + d.points) * 100) / 100 }
      })
    })

    const recorded = await recordSimulation({ simulationId, data: {
      config: {
        exams: examConfig.exams,
        deckIds: [...new Set(data.sections.flatMap((s) => s.decks.map(({ deck }) => deck.id)))],
        timeLimit: examConfig.timeLimit,
        timeMode: examConfig.timeMode,
      },
      exams: examConfig.exams,
      answers: data.results.map((r) => ({
        cardId: r.cardId,
        examId: r.examId,
        chosen: r.chosen,
        correct: r.correct,
        blank: r.blank,
      })),
      score: Math.round(scored.reduce((sum, s) => sum + s.points, 0) * 100) / 100,
      maxScore: scored.reduce((sum, s) => sum + s.maxPoints, 0),
      scoreByExam,
      scoreByDeck,
      duration: data.duration,
    } })
    setXpEvents(recorded?.xpEvents || [])
  }

  return (
    <>
      {phase !== 'exam' && (
        <div className="mb-6">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-teal-100 dark:bg-teal-900/20 rounded-xl flex items-center justify-center">
              <GraduationCap className="w-5 h-5 text-teal-600" />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-stone-900 dark:text-white">Modo Vestibular</h1>
              <p className="text-sm text-stone-500 dark:text-stone-400">
                Simulados UFPR, ENEM, FUVEST e ITA, sozinhos ou combinados
              </p>
            </div>
          </div>
        </div>
      )}

      {phase === 'config' && <VestibularConfig onStart={handleStart} />}

      {phase === 'exam' && examConfig && (
        <VestibularExam config={examConfig} onFinish={handleFinish} />
      )}

      {phase === 'result' && examData && (
        <VestibularResult
          examData={examData}
          xpEvents={xpEvents}
          onRetry={() => setPhase('config')}
          onHome={() => setPhase('config')}
        />
      )}
    </>
  )
}

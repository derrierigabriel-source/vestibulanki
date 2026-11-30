// Catálogo de vestibulares e regras de pontuação dos simulados. Módulo puro.
//
// Para adicionar um vestibular, inclua um objeto em EXAMS com:
//   { id, name, fullName, tagline, color, minutesPerQuestion, scoring, cutoffRatio, rules }
// e, se precisar de uma regra própria, trate-a em scoreSection().
//
// As notas de corte são REFERÊNCIAS ILUSTRATIVAS (fictícias), proporcionais ao
// número de questões do simulado. Não representam valores oficiais.

export const EXAMS = Object.freeze({
  ufpr: {
    id: 'ufpr',
    name: 'UFPR',
    fullName: 'Universidade Federal do Paraná',
    tagline: 'Erro desconta 0,25 ponto',
    color: '#0D9488',
    minutesPerQuestion: 3.75,
    scoring: { correct: 1, wrong: -0.25, blank: 0 },
    cutoffRatio: 0.525,
    rules: ['Acerto: +1,00', 'Erro: −0,25', 'Branco: 0,00', 'Nota mínima: 0'],
  },
  enem: {
    id: 'enem',
    name: 'ENEM',
    fullName: 'Exame Nacional do Ensino Médio',
    tagline: 'Nota estimada no estilo TRI',
    color: '#2563EB',
    minutesPerQuestion: 3.5,
    scoring: { correct: 1, wrong: 0, blank: 0 },
    cutoffRatio: 0.6,
    scaled: { min: 300, max: 900 },
    rules: [
      'Erro não desconta',
      'Questões difíceis valem mais',
      'Acertar difíceis errando fáceis indica chute e vale menos',
      'Nota estimada de 300 a 900',
    ],
  },
  fuvest: {
    id: 'fuvest',
    name: 'FUVEST',
    fullName: 'Fundação Universitária para o Vestibular (USP)',
    tagline: '1ª fase classificatória',
    color: '#DC2626',
    minutesPerQuestion: 3.33,
    scoring: { correct: 1, wrong: 0, blank: 0 },
    cutoffRatio: 0.55,
    rules: ['Acerto: +1', 'Erro e branco: 0', 'Corte para a 2ª fase'],
  },
  ita: {
    id: 'ita',
    name: 'ITA',
    fullName: 'Instituto Tecnológico de Aeronáutica',
    tagline: 'Nota mínima em cada matéria',
    color: '#7C3AED',
    minutesPerQuestion: 4.5,
    scoring: { correct: 1, wrong: 0, blank: 0 },
    cutoffRatio: 0.6,
    subjectMinRatio: 0.4,
    rules: ['Acerto: +1', 'Erro e branco: 0', 'Mínimo de 40% em cada matéria', 'Ritmo de prova mais longo'],
  },
})

export const EXAM_LIST = Object.freeze(Object.values(EXAMS))
export const DEFAULT_EXAM_ID = 'ufpr'

export const getExam = (id) => EXAMS[id] || EXAMS[DEFAULT_EXAM_ID]

const DIFFICULTY_WEIGHT = { easy: 1, medium: 1.5, hard: 2 }
const weightOf = (q) => DIFFICULTY_WEIGHT[q?.difficulty] ?? DIFFICULTY_WEIGHT.medium

const round2 = (n) => Math.round(n * 100) / 100

/** Pontos brutos de uma lista de resultados pela regra de acerto/erro/branco do vestibular. */
export function rawPoints(exam, results) {
  const s = exam.scoring
  return results.reduce((sum, r) => sum + (r.correct ? s.correct : r.blank ? s.blank : s.wrong), 0)
}

/**
 * Nota estimada no estilo ENEM: pondera pela dificuldade e penaliza a incoerência
 * (acertar difíceis errando as fáceis). Ilustrativa, não é a TRI oficial.
 */
export function enemEstimate(results, { min = 300, max = 900 } = {}) {
  if (!results.length) return { scaled: min, weighted: 0, maxWeighted: 0, suspicious: 0 }
  const easy = results.filter((r) => r.question?.difficulty === 'easy')
  const easyRate = easy.length ? easy.filter((r) => r.correct).length / easy.length : 1
  const coherent = easyRate >= 0.5
  let weighted = 0
  let suspicious = 0
  let maxWeighted = 0
  for (const r of results) {
    const w = weightOf(r.question)
    maxWeighted += w
    if (!r.correct) continue
    if (!coherent && w > 1) { weighted += 1; suspicious += 1 } else weighted += w
  }
  const scaled = Math.round(min + (max - min) * (weighted / maxWeighted))
  return { scaled, weighted: round2(weighted), maxWeighted: round2(maxWeighted), suspicious }
}

/** Agrupa resultados por baralho, na ordem em que aparecem. */
function groupByDeck(results) {
  const map = new Map()
  for (const r of results) {
    if (!map.has(r.deckId)) map.set(r.deckId, { deckId: r.deckId, deckName: r.deckName, results: [] })
    map.get(r.deckId).results.push(r)
  }
  return [...map.values()]
}

/**
 * Pontuação de uma seção (um vestibular) do simulado.
 * @param {string} examId
 * @param {{correct:boolean, wrong:boolean, blank:boolean, deckId:string, deckName?:string, question?:object}[]} results
 */
export function scoreSection(examId, results) {
  const exam = getExam(examId)
  const list = Array.isArray(results) ? results : []
  const correct = list.filter((r) => r.correct).length
  const blank = list.filter((r) => r.blank).length
  const wrong = list.length - correct - blank
  const maxPoints = list.length * exam.scoring.correct
  const points = round2(Math.max(0, rawPoints(exam, list)))

  const byDeck = groupByDeck(list).map((g) => {
    const c = g.results.filter((r) => r.correct).length
    return {
      ...g,
      correct: c,
      wrong: g.results.filter((r) => !r.correct && !r.blank).length,
      blank: g.results.filter((r) => r.blank).length,
      total: g.results.length,
      points: round2(Math.max(0, rawPoints(exam, g.results))),
      pct: g.results.length ? Math.round((c / g.results.length) * 100) : 0,
    }
  })

  const cutoff = round2(maxPoints * exam.cutoffRatio)
  const out = {
    examId: exam.id,
    total: list.length,
    correct, wrong, blank,
    points, maxPoints,
    pct: maxPoints ? Math.round((points / maxPoints) * 100) : 0,
    cutoff,
    byDeck,
    // valor principal mostrado na tela
    display: { value: points.toFixed(2).replace('.', ','), unit: `de ${maxPoints} pontos` },
    failedSubjects: [],
    notes: [],
  }

  if (exam.id === 'enem') {
    const est = enemEstimate(list, exam.scaled)
    const cutoffScaled = Math.round(exam.scaled.min + (exam.scaled.max - exam.scaled.min) * exam.cutoffRatio)
    out.scaled = est.scaled
    out.cutoffScaled = cutoffScaled
    out.passed = est.scaled >= cutoffScaled
    out.display = { value: String(est.scaled), unit: `nota estimada · ${correct}/${list.length} acertos` }
    if (est.suspicious > 0) {
      out.notes.push(`${est.suspicious} acerto(s) em questões médias/difíceis valeram menos porque você errou a maioria das fáceis.`)
    }
    return out
  }

  if (exam.id === 'ita') {
    const min = exam.subjectMinRatio
    out.failedSubjects = byDeck.filter((d) => d.total > 0 && d.correct / d.total < min).map((d) => d.deckName)
    out.passed = points >= cutoff && out.failedSubjects.length === 0
    if (out.failedSubjects.length) {
      out.notes.push(`Abaixo do mínimo de ${Math.round(min * 100)}% em: ${out.failedSubjects.join(', ')}.`)
    }
    return out
  }

  out.passed = points >= cutoff
  return out
}

/**
 * Placar de cada parte do simulado (uma parte por vestibular).
 * Resultados sem examId (simulados antigos) contam como UFPR.
 */
export function scoreSimulation(sections, results) {
  const list = Array.isArray(results) ? results : []
  return (sections || []).map(({ examId }) => {
    const res = list.filter((r) => (r.examId || DEFAULT_EXAM_ID) === examId)
    return { ...scoreSection(examId, res), results: res }
  })
}

/** Pontos exibidos para uma questão (ex.: "+1,00", "−0,25", "0"). */
export function questionPointsLabel(examId, r) {
  const s = getExam(examId).scoring
  const v = r.correct ? s.correct : r.blank ? s.blank : s.wrong
  if (v === 0) return '0'
  const abs = Math.abs(v).toFixed(2).replace('.', ',')
  return v > 0 ? `+${abs}` : `−${abs}`
}

/** Tempo proporcional sugerido (segundos), arredondado para cima em blocos de 5 min. */
export function proportionalTime(sections) {
  const minutes = (sections || []).reduce(
    (sum, s) => sum + (Number(s.questions) || 0) * getExam(s.examId).minutesPerQuestion,
    0,
  )
  if (minutes <= 0) return 0
  return Math.max(10, Math.ceil(minutes / 5) * 5) * 60
}

/** Nome do simulado: "UFPR" ou "UFPR + ENEM". */
export const examsLabel = (ids) => (ids || []).map((id) => getExam(id).name).join(' + ')

/**
 * Distribui cards entre seções sem repetir a mesma questão em duas seções.
 * @param {{examId:string, decks:{deckId:string, count:number}[]}[]} sections
 * @param {Record<string, object[]>} cardsByDeck  cards de múltipla escolha por baralho
 * @param {() => number} random
 */
export function pickSectionCards(sections, cardsByDeck, random = Math.random) {
  const pools = {}
  for (const [deckId, cards] of Object.entries(cardsByDeck || {})) {
    const pool = [...cards]
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1))
      ;[pool[i], pool[j]] = [pool[j], pool[i]]
    }
    pools[deckId] = pool
  }
  return sections.map((s) => ({
    examId: s.examId,
    decks: s.decks
      .map(({ deckId, count }) => ({ deckId, cards: (pools[deckId] || []).splice(0, Math.max(0, count)) }))
      .filter((d) => d.cards.length > 0),
  }))
}

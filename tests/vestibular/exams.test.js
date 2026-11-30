import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  EXAMS, EXAM_LIST, scoreSection, enemEstimate, proportionalTime, pickSectionCards,
  questionPointsLabel, examsLabel,
} from '../../src/vestibular/exams.js'

const r = (kind, deckId = 'd1', difficulty = 'medium') => ({
  correct: kind === 'c', wrong: kind === 'w', blank: kind === 'b',
  deckId, deckName: deckId, question: { difficulty },
})

test('catálogo tem UFPR, ENEM, FUVEST e ITA', () => {
  assert.deepEqual(EXAM_LIST.map((e) => e.id), ['ufpr', 'enem', 'fuvest', 'ita'])
  for (const e of EXAM_LIST) assert.ok(e.minutesPerQuestion > 0 && e.cutoffRatio > 0 && e.cutoffRatio < 1)
})

test('UFPR: erro desconta 0,25 e nota não fica negativa', () => {
  const s = scoreSection('ufpr', [r('c'), r('c'), r('w'), r('b')])
  assert.equal(s.points, 1.75)
  assert.equal(s.maxPoints, 4)
  assert.equal(scoreSection('ufpr', [r('w'), r('w')]).points, 0)
  assert.equal(questionPointsLabel('ufpr', r('w')), '−0,25')
  assert.equal(questionPointsLabel('ufpr', r('c')), '+1,00')
})

test('FUVEST: erro não desconta; corte proporcional', () => {
  const s = scoreSection('fuvest', [r('c'), r('w'), r('w'), r('b')])
  assert.equal(s.points, 1)
  assert.equal(s.cutoff, round(4 * EXAMS.fuvest.cutoffRatio))
  assert.equal(s.passed, false)
  assert.equal(questionPointsLabel('fuvest', r('w')), '0')
})

test('ITA: reprova se uma matéria fica abaixo de 40%, mesmo com nota alta', () => {
  const list = [
    ...Array.from({ length: 10 }, () => r('c', 'Mat')),
    r('c', 'Fis'), r('w', 'Fis'), r('w', 'Fis'), r('w', 'Fis'),
  ]
  const s = scoreSection('ita', list)
  assert.ok(s.points >= s.cutoff)
  assert.deepEqual(s.failedSubjects, ['Fis'])
  assert.equal(s.passed, false)
})

test('ENEM: difíceis valem mais, mas incoerência reduz a nota', () => {
  const coherent = [r('c', 'd', 'easy'), r('c', 'd', 'easy'), r('c', 'd', 'hard'), r('w', 'd', 'hard')]
  const est = enemEstimate(coherent)
  assert.equal(est.suspicious, 0)
  assert.equal(est.scaled, Math.round(300 + 600 * (4 / 6)))

  const chute = [r('w', 'd', 'easy'), r('w', 'd', 'easy'), r('c', 'd', 'hard'), r('c', 'd', 'hard')]
  const est2 = enemEstimate(chute)
  assert.equal(est2.suspicious, 2)
  assert.ok(est2.scaled < enemEstimate([r('c', 'd', 'easy'), r('c', 'd', 'easy'), r('w', 'd', 'hard'), r('w', 'd', 'hard')]).scaled + 1)
  assert.equal(enemEstimate([]).scaled, 300)
  assert.equal(scoreSection('enem', chute).notes.length, 1)
})

test('tempo proporcional soma o ritmo de cada vestibular', () => {
  assert.equal(proportionalTime([{ examId: 'ufpr', questions: 80 }]), 300 * 60)
  assert.equal(proportionalTime([{ examId: 'ufpr', questions: 2 }]), 10 * 60) // mínimo 10 min
  assert.equal(proportionalTime([]), 0)
  assert.equal(examsLabel(['ufpr', 'enem']), 'UFPR + ENEM')
})

test('simulado combinado não repete a mesma questão em duas seções', () => {
  const cards = { a: Array.from({ length: 5 }, (_, i) => ({ id: `a${i}` })) }
  const out = pickSectionCards(
    [{ examId: 'ufpr', decks: [{ deckId: 'a', count: 3 }] }, { examId: 'enem', decks: [{ deckId: 'a', count: 3 }] }],
    cards,
  )
  const ids = out.flatMap((s) => s.decks.flatMap((d) => d.cards.map((c) => c.id)))
  assert.equal(ids.length, 5)
  assert.equal(new Set(ids).size, 5)
  assert.equal(cards.a.length, 5) // não altera a entrada
})

function round(n) { return Math.round(n * 100) / 100 }

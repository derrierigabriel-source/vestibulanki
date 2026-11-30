import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  toDayKey, toDate, isDayKey, addDays, diffDays, lastDayKeys, weekdayOfKey,
} from '../../src/gamification/time.js'

test('toDayKey usa America/Sao_Paulo, não o fuso do dispositivo', () => {
  // 02:00 UTC de 22/11 ainda é 21/11 às 23:00 em Brasília (UTC-3)
  assert.equal(toDayKey(new Date('2026-11-22T02:00:00Z')), '2026-11-21')
  assert.equal(toDayKey(new Date('2026-11-22T03:00:00Z')), '2026-11-22')
})

test('toDayKey respeita o horário de verão histórico (2018)', () => {
  // O horário de verão começou em 04/11/2018 à 00:00 local (03:00 UTC)
  assert.equal(toDayKey(new Date('2018-11-04T02:30:00Z')), '2018-11-03')
  assert.equal(toDayKey(new Date('2018-11-04T03:30:00Z')), '2018-11-04')
  // Em janeiro de 2019 vigorava UTC-2: 01:30 UTC = 23:30 do dia anterior
  assert.equal(toDayKey(new Date('2019-01-10T01:30:00Z')), '2019-01-09')
  assert.equal(toDayKey(new Date('2019-01-10T02:30:00Z')), '2019-01-10')
})

test('toDate aceita Timestamp do Firestore, objetos {seconds}, strings e inválidos', () => {
  const ts = { toDate: () => new Date('2026-01-01T12:00:00Z') }
  assert.equal(toDate(ts).toISOString(), '2026-01-01T12:00:00.000Z')
  assert.equal(toDate({ seconds: 1767268800, nanoseconds: 0 }).toISOString(), '2026-01-01T12:00:00.000Z')
  assert.equal(toDate('2026-01-01T12:00:00Z').toISOString(), '2026-01-01T12:00:00.000Z')
  assert.equal(toDate(null), null)
  assert.equal(toDate('lixo'), null)
  assert.equal(toDayKey(null), null)
})

test('isDayKey valida formato e datas reais', () => {
  assert.equal(isDayKey('2026-02-28'), true)
  assert.equal(isDayKey('2026-02-30'), false)
  assert.equal(isDayKey('2026-2-1'), false)
  assert.equal(isDayKey(null), false)
})

test('aritmética de dias atravessa meses e anos', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01')
  assert.equal(addDays('2024-03-01', -1), '2024-02-29')
  assert.equal(diffDays('2026-01-30', '2026-02-02'), 3)
  assert.equal(diffDays('2026-02-02', '2026-01-30'), -3)
  assert.deepEqual(lastDayKeys(3, '2026-01-01'), ['2025-12-30', '2025-12-31', '2026-01-01'])
  assert.equal(weekdayOfKey('2026-11-21'), 6) // sábado
})

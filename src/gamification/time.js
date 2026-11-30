// Utilitários de data da gamificação.
// Todas as datas de calendário (streak, meta diária, histórico) são definidas
// pelo fuso America/Sao_Paulo, independentemente do fuso do dispositivo.
// Módulo puro: sem dependência do Firebase, para poder ser testado no Node.

export const APP_TIME_ZONE = 'America/Sao_Paulo'

const DAY_KEY_RE = /^\d{4}-\d{2}-\d{2}$/
const MS_PER_DAY = 86_400_000

const dayFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: APP_TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

/**
 * Converte valores de data vindos do Firestore ou do app em Date.
 * Aceita Timestamp do Firestore (duck typing), Date, ISO string, milissegundos
 * e objetos { seconds, nanoseconds }. Retorna null quando não for possível.
 */
export function toDate(value) {
  if (value == null) return null
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? null : value
  if (typeof value.toDate === 'function') return value.toDate()
  if (typeof value === 'object' && typeof value.seconds === 'number') {
    return new Date(value.seconds * 1000 + Math.floor((value.nanoseconds || 0) / 1e6))
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const d = new Date(value)
    return Number.isNaN(d.getTime()) ? null : d
  }
  return null
}

/** Chave do dia (YYYY-MM-DD) em America/Sao_Paulo. */
export function toDayKey(value = new Date()) {
  const date = toDate(value)
  if (!date) return null
  const parts = dayFormatter.formatToParts(date)
  const get = (type) => parts.find((p) => p.type === type)?.value
  return `${get('year')}-${get('month')}-${get('day')}`
}

export function isDayKey(key) {
  if (typeof key !== 'string' || !DAY_KEY_RE.test(key)) return false
  const [y, m, d] = key.split('-').map(Number)
  const date = new Date(Date.UTC(y, m - 1, d))
  return date.getUTCFullYear() === y && date.getUTCMonth() === m - 1 && date.getUTCDate() === d
}

// Aritmética de calendário feita em UTC sobre a própria chave,
// para não depender de fuso nem de horário de verão.
function keyToUtcMs(key) {
  const [y, m, d] = key.split('-').map(Number)
  return Date.UTC(y, m - 1, d)
}

function utcMsToKey(ms) {
  return new Date(ms).toISOString().slice(0, 10)
}

/** Soma (ou subtrai) dias a uma chave de dia. */
export function addDays(key, amount) {
  return utcMsToKey(keyToUtcMs(key) + amount * MS_PER_DAY)
}

/** Diferença em dias de calendário: diffDays('2026-01-01', '2026-01-03') === 2. */
export function diffDays(fromKey, toKey) {
  return Math.round((keyToUtcMs(toKey) - keyToUtcMs(fromKey)) / MS_PER_DAY)
}

/** Lista as últimas `count` chaves de dia terminando em `endKey` (inclusive), em ordem crescente. */
export function lastDayKeys(count, endKey = toDayKey()) {
  return Array.from({ length: count }, (_, i) => addDays(endKey, i - (count - 1)))
}

/** Dia da semana da chave (0 = domingo … 6 = sábado). */
export function weekdayOfKey(key) {
  return new Date(keyToUtcMs(key)).getUTCDay()
}

/** Date ao meio-dia UTC da chave, útil apenas para formatação de rótulos. */
export function dayKeyToDate(key) {
  return new Date(keyToUtcMs(key) + MS_PER_DAY / 2)
}

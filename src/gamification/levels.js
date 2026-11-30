// Curva de níveis (Fase 2). Módulo puro.
// XP total para alcançar o nível L: 50 · L · (L − 1)
//   nível 2 = 100 · nível 3 = 300 · nível 5 = 1.000 · nível 10 = 4.500

const BASE = 50

export function xpForLevel(level) {
  const l = Math.max(1, Math.floor(level))
  return BASE * l * (l - 1)
}

export function levelFromXp(xp) {
  const x = Math.max(0, Math.floor(Number(xp) || 0))
  let level = Math.max(1, Math.floor((1 + Math.sqrt(1 + (4 * x) / BASE)) / 2))
  // Corrige eventuais erros de ponto flutuante nas fronteiras
  while (xpForLevel(level + 1) <= x) level += 1
  while (level > 1 && xpForLevel(level) > x) level -= 1
  return level
}

/** Progresso dentro do nível atual. */
export function levelProgress(xp) {
  const total = Math.max(0, Math.floor(Number(xp) || 0))
  const level = levelFromXp(total)
  const base = xpForLevel(level)
  const next = xpForLevel(level + 1)
  const current = total - base
  const needed = next - base
  return { level, total, current, needed, toNext: next - total, pct: Math.round((current / needed) * 100) }
}

// Títulos temáticos da jornada até o vestibular.
const TITLES = [
  [1, 'Calouro'],
  [3, 'Estudante'],
  [5, 'Dedicado'],
  [8, 'Focado'],
  [12, 'Veterano'],
  [17, 'Mestre dos Cards'],
  [23, 'Aprovado'],
  [30, 'Lenda do Vestibular'],
]

export function levelTitle(level) {
  let title = TITLES[0][1]
  for (const [min, name] of TITLES) if (level >= min) title = name
  return title
}

/** Próximo título a desbloquear: { level, title } ou null no último. */
export function nextTitle(level) {
  const found = TITLES.find(([min]) => min > level)
  return found ? { level: found[0], title: found[1] } : null
}

/** O título mudou exatamente ao chegar neste nível? */
export function isTitleUnlock(level) {
  return level > 1 && levelTitle(level) !== levelTitle(level - 1)
}

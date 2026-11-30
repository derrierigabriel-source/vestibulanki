// Conquistas (Fase 3). Módulo puro.
//
// Para adicionar uma conquista nova, basta incluir um objeto em ACHIEVEMENTS:
//   - por métrica: { id, category, rarity, icon, title, description, metric, threshold }
//   - especial (avaliada no momento da atividade): { ..., special: true }
// O desbloqueio, o progresso, a recompensa de XP e a interface são automáticos.

import { dayTotals, isStudyDay } from './days.js'
import { normalizeStreak } from './streak.js'
import { levelFromXp, xpForLevel } from './levels.js'

export const RARITIES = Object.freeze({
  common: { label: 'Comum', xp: 10, color: '#94A3B8' },
  rare: { label: 'Rara', xp: 25, color: '#3B82F6' },
  epic: { label: 'Épica', xp: 50, color: '#A855F7' },
  legendary: { label: 'Lendária', xp: 100, color: '#F59E0B' },
})

export const CATEGORIES = Object.freeze({
  constancia: 'Constância',
  estudo: 'Estudo',
  precisao: 'Precisão',
  simulados: 'Simulados',
  metas: 'Metas',
  evolucao: 'Evolução',
})

export const METRIC_LABELS = Object.freeze({
  bestStreak: 'dias seguidos',
  studyDays: 'dias estudados',
  cards: 'cards revisados',
  sessions: 'sessões concluídas',
  correct: 'acertos',
  simulations: 'simulados',
  goalsMet: 'metas batidas',
  level: 'nível',
})

export const ACHIEVEMENTS = Object.freeze([
  // Constância
  { id: 'streak_3', category: 'constancia', rarity: 'common', icon: 'Flame', title: 'Pegando fogo', description: 'Mantenha uma sequência de 3 dias.', metric: 'bestStreak', threshold: 3 },
  { id: 'streak_7', category: 'constancia', rarity: 'rare', icon: 'Flame', title: 'Semana perfeita', description: 'Mantenha uma sequência de 7 dias.', metric: 'bestStreak', threshold: 7 },
  { id: 'streak_30', category: 'constancia', rarity: 'epic', icon: 'Flame', title: 'Hábito formado', description: 'Mantenha uma sequência de 30 dias.', metric: 'bestStreak', threshold: 30 },
  { id: 'streak_100', category: 'constancia', rarity: 'legendary', icon: 'Crown', title: 'Imparável', description: 'Mantenha uma sequência de 100 dias.', metric: 'bestStreak', threshold: 100 },
  { id: 'days_30', category: 'constancia', rarity: 'rare', icon: 'CalendarCheck', title: 'Mês de estudos', description: 'Estude em 30 dias diferentes.', metric: 'studyDays', threshold: 30 },

  // Estudo
  { id: 'cards_10', category: 'estudo', rarity: 'common', icon: 'Footprints', title: 'Primeiros passos', description: 'Revise 10 cards.', metric: 'cards', threshold: 10 },
  { id: 'cards_100', category: 'estudo', rarity: 'common', icon: 'BookOpen', title: 'Centena', description: 'Revise 100 cards.', metric: 'cards', threshold: 100 },
  { id: 'cards_500', category: 'estudo', rarity: 'rare', icon: 'Library', title: 'Rato de biblioteca', description: 'Revise 500 cards.', metric: 'cards', threshold: 500 },
  { id: 'cards_2000', category: 'estudo', rarity: 'epic', icon: 'Brain', title: 'Memória de elefante', description: 'Revise 2.000 cards.', metric: 'cards', threshold: 2000 },
  { id: 'cards_10000', category: 'estudo', rarity: 'legendary', icon: 'Gem', title: 'Enciclopédia viva', description: 'Revise 10.000 cards.', metric: 'cards', threshold: 10000 },
  { id: 'sessions_1', category: 'estudo', rarity: 'common', icon: 'Rocket', title: 'Decolagem', description: 'Conclua sua primeira sessão de estudo.', metric: 'sessions', threshold: 1 },
  { id: 'sessions_25', category: 'estudo', rarity: 'rare', icon: 'Layers', title: 'Ritmo de estudo', description: 'Conclua 25 sessões de estudo.', metric: 'sessions', threshold: 25 },
  { id: 'sessions_100', category: 'estudo', rarity: 'epic', icon: 'Mountain', title: 'Maratonista', description: 'Conclua 100 sessões de estudo.', metric: 'sessions', threshold: 100 },

  // Precisão
  { id: 'correct_50', category: 'precisao', rarity: 'common', icon: 'Crosshair', title: 'Mira certa', description: 'Acerte 50 cards.', metric: 'correct', threshold: 50 },
  { id: 'correct_500', category: 'precisao', rarity: 'rare', icon: 'Target', title: 'Precisão cirúrgica', description: 'Acerte 500 cards.', metric: 'correct', threshold: 500 },
  { id: 'perfect_session', category: 'precisao', rarity: 'rare', icon: 'CheckCheck', title: 'Gabaritou', description: 'Conclua uma sessão com 10+ cards sem errar nenhum.', special: true },

  // Simulados
  { id: 'sim_1', category: 'simulados', rarity: 'common', icon: 'GraduationCap', title: 'Primeira prova', description: 'Entregue seu primeiro simulado.', metric: 'simulations', threshold: 1 },
  { id: 'sim_10', category: 'simulados', rarity: 'rare', icon: 'Award', title: 'Treino de prova', description: 'Entregue 10 simulados.', metric: 'simulations', threshold: 10 },
  { id: 'sim_ace', category: 'simulados', rarity: 'epic', icon: 'Medal', title: 'Nota de aprovação', description: 'Acerte 80% ou mais de um simulado com 10+ questões.', special: true },

  // Metas
  { id: 'goal_1', category: 'metas', rarity: 'common', icon: 'Target', title: 'Meta cumprida', description: 'Bata sua meta diária pela primeira vez.', metric: 'goalsMet', threshold: 1 },
  { id: 'goal_7', category: 'metas', rarity: 'rare', icon: 'Star', title: 'Disciplina', description: 'Bata sua meta diária em 7 dias.', metric: 'goalsMet', threshold: 7 },
  { id: 'goal_30', category: 'metas', rarity: 'epic', icon: 'Sparkles', title: 'Constância de aço', description: 'Bata sua meta diária em 30 dias.', metric: 'goalsMet', threshold: 30 },

  // Evolução
  { id: 'level_3', category: 'evolucao', rarity: 'common', icon: 'Zap', title: 'Estudante', description: 'Alcance o nível 3.', metric: 'level', threshold: 3 },
  { id: 'level_5', category: 'evolucao', rarity: 'rare', icon: 'Zap', title: 'Dedicado', description: 'Alcance o nível 5.', metric: 'level', threshold: 5 },
  { id: 'level_10', category: 'evolucao', rarity: 'epic', icon: 'Trophy', title: 'Veterano em formação', description: 'Alcance o nível 10.', metric: 'level', threshold: 10 },
  { id: 'level_23', category: 'evolucao', rarity: 'legendary', icon: 'Crown', title: 'Aprovado', description: 'Alcance o nível 23.', metric: 'level', threshold: 23 },
])

export const ACHIEVEMENTS_BY_ID = Object.freeze(Object.fromEntries(ACHIEVEMENTS.map((a) => [a.id, a])))

export const achievementXp = (a) => RARITIES[a.rarity]?.xp ?? 0

/** Métricas do usuário a partir dos documentos de dia e do estado. */
export function computeMetrics(days, state) {
  const m = { cards: 0, correct: 0, sessions: 0, simulations: 0, studyDays: 0, goalsMet: 0 }
  for (const day of Object.values(days || {})) {
    const t = dayTotals(day)
    m.cards += t.cards
    m.correct += t.correct
    m.sessions += t.sessions
    m.simulations += t.simulations
    if (isStudyDay(day)) m.studyDays += 1
    if (day?.goalMet === true) m.goalsMet += 1
  }
  m.bestStreak = normalizeStreak(state?.streak).best
  m.xp = Math.max(0, Number(state?.xp) || 0)
  m.level = levelFromXp(m.xp)
  return m
}

export function achievementProgress(achievement, metrics, unlocked = false) {
  if (unlocked) return { current: 1, target: 1, pct: 100, done: true }
  if (achievement.special) return { current: 0, target: 1, pct: 0, done: false }
  const current = Math.max(0, metrics?.[achievement.metric] || 0)
  const target = achievement.threshold
  // Nível: a barra mede o XP acumulado até o XP do nível-alvo (mais fiel que "2 de 3")
  const ratio = achievement.metric === 'level' && Number.isFinite(metrics?.xp)
    ? metrics.xp / xpForLevel(target)
    : current / target
  return { current: Math.min(current, target), target, pct: Math.min(100, Math.round(ratio * 100)), done: current >= target }
}

/** Conquistas por métrica já merecidas e ainda não desbloqueadas. */
export function eligibleAchievements(metrics, unlockedIds) {
  const unlocked = unlockedIds instanceof Set ? unlockedIds : new Set(unlockedIds || [])
  return ACHIEVEMENTS.filter((a) => !a.special && !unlocked.has(a.id) && achievementProgress(a, metrics).done)
}

// ─── Condições das conquistas especiais ───────────────────────────────────────

/** "Gabaritou": sessão concluída com 10+ cards, todos certos. */
export function isPerfectSession({ status, cards }) {
  const list = Array.isArray(cards) ? cards : []
  return (status == null || status === 'completed') && list.length >= 10 && list.every((c) => c?.result === 'correct')
}

/** "Nota de aprovação": 10+ questões e ≥ 80% de acertos sobre o total. */
export function isSimulationAce(answers) {
  const list = Array.isArray(answers) ? answers : []
  if (list.length < 10) return false
  const correct = list.filter((a) => a && !a.blank && a.correct).length
  return correct / list.length >= 0.8
}

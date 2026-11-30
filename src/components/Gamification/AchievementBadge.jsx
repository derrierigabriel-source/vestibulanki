import {
  Flame, Crown, CalendarCheck, Footprints, BookOpen, Library, Brain, Gem, Rocket, Layers, Mountain,
  Crosshair, Target, CheckCheck, GraduationCap, Award, Medal, Star, Sparkles, Zap, Trophy, Lock,
} from 'lucide-react'
import { RARITIES } from '../../gamification/achievements'
import './achievements.css'

// Ícones usados pelo catálogo (src/gamification/achievements.js)
const ICONS = {
  Flame, Crown, CalendarCheck, Footprints, BookOpen, Library, Brain, Gem, Rocket, Layers, Mountain,
  Crosshair, Target, CheckCheck, GraduationCap, Award, Medal, Star, Sparkles, Zap, Trophy,
}

/** Medalha da conquista, colorida pela raridade (cinza tracejada se bloqueada). */
export default function AchievementBadge({ achievement, unlocked, size = 52 }) {
  const Icon = ICONS[achievement.icon] || Trophy
  const color = RARITIES[achievement.rarity]?.color
  return (
    <span
      className={`gm-ach-badge${unlocked ? '' : ' is-locked'}`}
      data-rarity={achievement.rarity}
      style={{ '--gm-ach-size': `${size}px`, '--gm-ach-color': color }}
      aria-hidden="true"
    >
      <Icon style={{ width: size * 0.46, height: size * 0.46 }} />
      {!unlocked && (
        <span className="gm-ach-badge__lock">
          <Lock style={{ width: 10, height: 10 }} />
        </span>
      )}
    </span>
  )
}

import './xp.css'

/** Selo com o número do nível. */
export default function LevelBadge({ level, size = 36, title }) {
  return (
    <span
      className="gm-level"
      style={{ '--gm-level-size': `${size}px` }}
      title={title ? `Nível ${level} · ${title}` : `Nível ${level}`}
      aria-label={`Nível ${level}`}
    >
      {level}
    </span>
  )
}

import './gamification.css'

/** Anel de progresso da meta diária (cards revisados / meta). */
export default function DailyGoalRing({ cards, goal, size = 64, stroke = 7 }) {
  const pct = goal > 0 ? Math.min(1, cards / goal) : 0
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const done = cards >= goal

  return (
    <svg
      className={`gm-ring${done ? ' is-done' : ''}`}
      width={size}
      height={size}
      viewBox={`0 0 ${size} ${size}`}
      role="img"
      aria-label={`${cards} de ${goal} cards da meta diária`}
    >
      <circle className="gm-ring__track" cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} />
      <circle
        className="gm-ring__bar"
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={c * (1 - pct)}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
      />
      <text
        x="50%"
        y="50%"
        dominantBaseline="central"
        textAnchor="middle"
        style={{ fill: 'var(--fg-1)', fontSize: size * 0.22, fontWeight: 700 }}
      >
        {Math.round(pct * 100)}%
      </text>
    </svg>
  )
}

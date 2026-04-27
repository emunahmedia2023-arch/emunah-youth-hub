export default function StatCard({ title, value, subtitle, tone = 'default' }) {
  return (
    <article className={`stat-card stat-card-${tone}`}>
      <p>{title}</p>
      <h3>{value ?? 0}</h3>
      {subtitle && <span>{subtitle}</span>}
    </article>
  );
}
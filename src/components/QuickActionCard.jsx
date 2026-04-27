import { Link } from 'react-router-dom';

export default function QuickActionCard({
  to,
  icon: Icon,
  title,
  description,
  meta,
  tone = 'default',
}) {
  return (
    <Link to={to} className={`quick-action-card quick-action-${tone}`}>
      <div className="quick-action-icon">
        {Icon && <Icon size={24} />}
      </div>

      <div>
        <h3>{title}</h3>
        <p>{description}</p>
        {meta && <span>{meta}</span>}
      </div>
    </Link>
  );
}
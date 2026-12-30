export function PositionBadge({ position, color }: { position: string; color?: string }) {
  return <span className="position-badge">
    {color && <span className="role-color-swatch" style={{ backgroundColor: color }} aria-hidden="true" />}
    <span>{position}</span>
  </span>;
}

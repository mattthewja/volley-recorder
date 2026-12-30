export function PlayerFilterChoices({ title, options, selected, onChange }: {
  title: string;
  options: { value: string | null; label: string }[];
  selected: readonly (string | null)[];
  onChange: (selected: (string | null)[]) => void;
}) {
  return <details>
    <summary>{title}{selected.length > 0 && ` (${selected.length})`}</summary>
    <div className="player-filter-options">
      {options.map(({ value, label }) => <label className="inline" key={value ?? ""}>
        <input type="checkbox" checked={selected.includes(value)}
          onChange={(event) => onChange(event.target.checked ? [...selected, value] : selected.filter((item) => item !== value))} />
        {label}
      </label>)}
    </div>
  </details>;
}

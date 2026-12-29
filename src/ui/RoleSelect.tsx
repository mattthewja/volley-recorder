import type { ChangeEvent } from "react";
import type { Role } from "../model/roster";

export function RoleSelect({ roles, current, onChange, name, label, disabled }: {
  roles: Role[];
  current?: string | null;
  onChange?: (value: string | null) => void;
  name?: string;
  label?: string;
  disabled?: boolean;
}) {
  const choice = current ?? "";
  return <select name={name} aria-label={label} disabled={disabled}
    {...(onChange ? { value: choice, onChange: (event: ChangeEvent<HTMLSelectElement>) => onChange(event.target.value || null) }
      : { defaultValue: choice })}>
    <option value="">–</option>
    {choice && !roles.some(({ name }) => name === choice) && <option value={choice}>{choice}</option>}
    {roles.map((role) => <option key={role.id} value={role.name}>{role.name}</option>)}
  </select>;
}

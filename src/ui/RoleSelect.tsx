import { useState } from "react";
import type { Role } from "../model/roster";

export function RoleSelect({ roles, current, onChange, name, label, disabled }: {
  roles: Pick<Role, "id" | "name">[];
  current?: string | null;
  onChange?: (value: string | null) => void;
  name?: string;
  label?: string;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState(() => ({
    name: current ?? "", id: roles.find(({ name }) => name === current)?.id,
  }));
  const role = roles.find(({ id }) => id === draft.id);
  // Follow a renamed choice by ID, retaining its last label if it is later removed.
  if (!onChange && role && role.name !== draft.name) setDraft({ id: role.id, name: role.name });
  const choice = onChange ? current ?? "" : role?.name ?? draft.name;
  return <select name={name} aria-label={label} disabled={disabled} value={choice} onChange={(event) => {
    const name = event.target.value;
    if (onChange) onChange(name || null);
    else setDraft({ name, id: roles.find((role) => role.name === name)?.id });
  }}>
    <option value="">–</option>
    {choice && !roles.some(({ name }) => name === choice) && <option value={choice}>{choice}</option>}
    {roles.map((role) => <option key={role.id} value={role.name}>{role.name}</option>)}
  </select>;
}

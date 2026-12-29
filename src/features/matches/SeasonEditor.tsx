import type { FormEvent } from "react";
import type { DirectoryChange } from "../../desktop/contracts";
import type { Season } from "../../model/roster";

export function SeasonEditor({ season, busy, onSave, onCancel }: {
  season: Season;
  busy: boolean;
  onSave: (change: DirectoryChange) => Promise<boolean>;
  onCancel: () => void;
}) {
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    if (await onSave({
      kind: "season", season_id: season.id, name: String(fields.get("name")), start_date: String(fields.get("start_date")),
    })) onCancel();
  }

  return <section className="editor">
    <h1>Edit season</h1>
    <form onSubmit={(event) => void submit(event)}>
      <fieldset disabled={busy}>
        <legend>Season settings</legend>
        <label>Name <input name="name" defaultValue={season.name} required autoFocus /></label>
        <label>Start date <input name="start_date" type="date" defaultValue={season.start_date} required /></label>
      </fieldset>
      <div className="toolbar">
        <button className="primary" disabled={busy}>Save changes</button>
        <button type="button" disabled={busy} onClick={onCancel}>Cancel</button>
      </div>
    </form>
  </section>;
}

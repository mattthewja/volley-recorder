import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import type { SetSummary } from "../../model/recording";
import { ConfirmRemoval } from "../../ui/ConfirmRemoval";

type Result = Promise<string | null>;

type Props = {
  sets: SetSummary[];
  active?: SetSummary;
  busy: boolean;
  onSelect: (id: number) => void;
  onAdd: (number?: number) => Result;
  onRenumber: (set: SetSummary, number: number) => Result;
  onComplete: (set: SetSummary) => void;
  onDelete: (set: SetSummary) => Result;
  children: ReactNode;
};

export function SetControls({ sets, active, busy, onSelect, onAdd, onRenumber, onComplete, onDelete, children }: Props) {
  const [editor, setEditor] = useState<"create" | SetSummary>();
  const [focusedTab, setFocusedTab] = useState<number>();
  let nextNumber = 1;
  for (const set of sets) {
    if (set.number !== nextNumber) break;
    nextNumber += 1;
  }

  function moveTabFocus(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    const last = sets.length - 1;
    let next: number;
    switch (event.key) {
      case "ArrowLeft": next = index === 0 ? last : index - 1; break;
      case "ArrowRight": next = index === last ? 0 : index + 1; break;
      case "Home": next = 0; break;
      case "End": next = last; break;
      default: return;
    }
    event.preventDefault();
    (event.currentTarget.parentElement?.children[next] as HTMLButtonElement | undefined)?.focus();
  }

  return <section className="set-controls" aria-label="Set management">
    <div className="set-navigation">
      {sets.length > 0 && <div className="set-tabs" role="tablist" aria-label="Match sets" onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setFocusedTab(undefined);
      }}>
        {sets.map((set, index) => <button key={set.id} type="button" role="tab" id={`set-tab-${set.id}`}
          aria-selected={set.id === active?.id} aria-controls="active-set-panel" aria-disabled={busy}
          tabIndex={set.id === (focusedTab ?? active?.id ?? sets[0].id) ? 0 : -1}
          onFocus={() => setFocusedTab(set.id)} onKeyDown={(event) => moveTabFocus(event, index)}
          onClick={() => { if (!busy && set.id !== active?.id) onSelect(set.id); }}>
          Set {set.number}{set.completed && <small> · Complete</small>}
        </button>)}
      </div>}
      <button type="button" className="primary" disabled={busy} onClick={() => setEditor("create")}>+ New set</button>
    </div>
    <div className="toolbar set-actions">
      {active && <>
      <button type="button" disabled={busy} onClick={() => setEditor(active)}>Edit set…</button>
      <button type="button" disabled={busy} onClick={() => onComplete(active)}>{active.completed ? "Reopen set" : "Complete set"}</button>
      <ConfirmRemoval key={active.id} label="Delete set…" title={`Delete Set ${active.number}?`}
        details="This erases the set’s counts, notes, and entry history. A deletion receipt stays in Match Review. Undo cannot restore the set."
        confirmLabel={`Delete Set ${active.number}`} busy={busy} onConfirm={() => onDelete(active)} />
      </>}
      {children}
    </div>
    {editor && <SetNumberDialog
      title={editor === "create" ? "New set" : `Edit Set ${editor.number}`}
      initialNumber={editor === "create" ? nextNumber : editor.number}
      submitLabel={editor === "create" ? "Create set" : "Save changes"}
      busy={busy}
      onClose={() => setEditor(undefined)}
      onSave={editor === "create" ? (number) => onAdd(number) : (number) => onRenumber(editor, number)} />}
  </section>;
}

function SetNumberDialog({ title, initialNumber, submitLabel, busy, onClose, onSave }: {
  title: string;
  initialNumber: number;
  submitLabel: string;
  busy: boolean;
  onClose: () => void;
  onSave: (number: number) => Result;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [error, setError] = useState("");
  useEffect(() => { dialog.current?.showModal(); }, []);

  function close() {
    dialog.current?.close();
    onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setError("");
    const number = Number(new FormData(event.currentTarget).get("number"));
    const failure = await onSave(number);
    if (failure) setError(failure);
    else close();
  }

  return <dialog ref={dialog} aria-labelledby="set-editor-title" onCancel={(event) => {
    event.preventDefault();
    if (!busy) close();
  }}>
    <h2 id="set-editor-title">{title}</h2>
    {error && <p className="error" role="alert">{error}</p>}
    <form onSubmit={(event) => void submit(event)}>
      <label>Set number
        <input name="number" type="number" min="1" max={Number.MAX_SAFE_INTEGER} defaultValue={initialNumber}
          autoFocus required disabled={busy} />
      </label>
      <div className="toolbar">
        <button className="primary" disabled={busy}>{submitLabel}</button>
        <button type="button" disabled={busy} onClick={close}>Cancel</button>
      </div>
    </form>
  </dialog>;
}

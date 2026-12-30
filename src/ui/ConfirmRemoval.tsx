import { useId, useRef, useState } from "react";

export function ConfirmRemoval({ label, accessibleLabel, title, details, confirmLabel, busy, onConfirm }: {
  label: string;
  accessibleLabel?: string;
  title: string;
  details: string;
  confirmLabel: string;
  busy: boolean;
  onConfirm: () => Promise<string | null>;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const detailsId = useId();
  const [error, setError] = useState("");
  return <>
    <button type="button" aria-label={accessibleLabel} disabled={busy} onClick={() => {
      setError("");
      dialog.current?.showModal();
    }}>{label}</button>
    <dialog ref={dialog} aria-labelledby={titleId} aria-describedby={detailsId}
      onCancel={(event) => { if (busy) event.preventDefault(); }}>
      <h2 id={titleId}>{title}</h2>
      <p id={detailsId}>{details}</p>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="toolbar">
        <button type="button" autoFocus disabled={busy} onClick={() => dialog.current?.close()}>Cancel</button>
        <button type="button" className="destructive" disabled={busy} onClick={async () => {
          setError("");
          const failure = await onConfirm();
          if (failure) setError(failure);
          else dialog.current?.close();
        }}>{confirmLabel}</button>
      </div>
    </dialog>
  </>;
}

import { useEffect, useId, useRef, useState, type ReactNode } from "react";

export function ActionDialog({ title, submitLabel, disabled, className, children, onSave, onClose }: {
  title: string;
  submitLabel: string;
  disabled?: boolean;
  className?: string;
  children: ReactNode;
  onSave: (fields: FormData) => Promise<string | null>;
  onClose: () => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const pending = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { modal.current?.showModal(); }, []);

  function close() {
    modal.current?.close();
    onClose();
  }

  return <dialog className={className} ref={modal} aria-labelledby={titleId} onCancel={(event) => {
    event.preventDefault();
    if (!pending.current) close();
  }}>
    <h2 id={titleId}>{title}</h2>
    {error && <p role="alert" className="error">{error}</p>}
    <form onSubmit={async (event) => {
      event.preventDefault();
      if (pending.current || disabled) return;
      const fields = new FormData(event.currentTarget);
      pending.current = true;
      setSaving(true);
      setError("");
      try {
        const failure = await onSave(fields);
        if (failure) setError(failure);
        else close();
      } catch (failure) {
        setError(String(failure).replace(/^Error: /, ""));
      } finally {
        pending.current = false;
        setSaving(false);
      }
    }}>
      <fieldset className="dialog-fields" disabled={saving}>
        {children}
        <div className="toolbar">
          <button className="primary" disabled={disabled}>{submitLabel}</button>
          <button type="button" onClick={close}>Cancel</button>
        </div>
      </fieldset>
    </form>
  </dialog>;
}

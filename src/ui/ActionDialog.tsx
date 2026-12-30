import { useEffect, useId, useRef, useState, type ReactNode } from "react";
import { Toast, useToast } from "./Toast";

export function ActionDialog({ title, submitLabel, disabled, className, toastErrors, children, onSave, onClose }: {
  title: string;
  submitLabel: string;
  disabled?: boolean;
  className?: string;
  toastErrors?: boolean;
  children: ReactNode;
  onSave: (fields: FormData) => Promise<string | null>;
  onClose: () => void;
}) {
  const modal = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const pending = useRef(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const toast = useToast();
  useEffect(() => { modal.current?.showModal(); }, []);

  function close() {
    modal.current?.close();
    onClose();
  }

  function showError(message: string) {
    if (toastErrors) toast.notify(message, "error");
    else setError(message);
  }

  return <dialog className={className} ref={modal} aria-labelledby={titleId} onCancel={(event) => {
    event.preventDefault();
    if (!pending.current) close();
  }}>
    <h2 id={titleId}>{title}</h2>
    {error && <p role="alert" className="error">{error}</p>}
    {toastErrors && <Toast {...toast} />}
    <form onSubmit={async (event) => {
      event.preventDefault();
      if (pending.current || disabled) return;
      const fields = new FormData(event.currentTarget);
      pending.current = true;
      setSaving(true);
      setError("");
      toast.dismiss();
      try {
        const failure = await onSave(fields);
        if (failure) showError(failure);
        else close();
      } catch (failure) {
        showError(String(failure).replace(/^Error: /, ""));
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

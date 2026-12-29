import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from "react";

export function CreateRecordDialog({ title, children, onCreate, onCreated, onClose }: {
  title: string;
  children: ReactNode;
  onCreate: (fields: FormData) => Promise<number>;
  onCreated: (id: number) => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => { dialog.current?.showModal(); }, []);

  function close() {
    dialog.current?.close();
    onClose();
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending.current) return;
    const fields = new FormData(event.currentTarget);
    pending.current = true;
    setBusy(true);
    setError("");
    let id: number;
    try {
      id = await onCreate(fields);
    } catch (failure) {
      setError(String(failure));
      pending.current = false;
      setBusy(false);
      return;
    }
    close();
    onCreated(id);
  }

  return <dialog ref={dialog} aria-labelledby={titleId} onCancel={(event) => {
    event.preventDefault();
    if (!pending.current) close();
  }}>
    <h2 id={titleId}>{title}</h2>
    {error && <p className="error" role="alert">{error}</p>}
    <form onSubmit={(event) => void submit(event)}>
      <fieldset className="dialog-fields" disabled={busy}>
        {children}
        <div className="toolbar">
          <button className="primary">Create</button>
          <button type="button" onClick={close}>Cancel</button>
        </div>
      </fieldset>
    </form>
  </dialog>;
}

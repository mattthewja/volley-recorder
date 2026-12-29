import { useRef, useState } from "react";

export type RunTask = (task: () => Promise<void>) => Promise<void>;

export function useTask() {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const run: RunTask = async (task) => {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    setError("");
    try {
      await task();
    } catch (failure) {
      setError(String(failure));
    } finally {
      pending.current = false;
      setBusy(false);
    }
  };

  return { busy, error, setError, run };
}

import { useCallback, useEffect, useState } from "react";

type Tone = "success" | "info" | "error";
type Notice = { message: string; tone: Tone };
export type Notify = (message: string, tone?: Tone) => void;

export function useToast() {
  const [notice, setNotice] = useState<Notice>();
  const notify: Notify = (message, tone = "success") => setNotice({ message, tone });
  const dismiss = useCallback(() => setNotice(undefined), []);
  return { notice, notify, dismiss };
}

export function Toast({ notice, dismiss }: { notice?: Notice; dismiss: () => void }) {
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  useEffect(() => {
    if (!notice || notice.tone === "error" || hovered || focused) return;
    const timer = window.setTimeout(dismiss, 6000);
    return () => window.clearTimeout(timer);
  }, [notice, dismiss, hovered, focused]);

  return <div className={notice ? "notification-toast" : undefined} data-tone={notice?.tone}
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}
    onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}>
    <div role="status">{notice?.tone !== "error" && notice?.message}</div>
    <div role="alert">{notice?.tone === "error" && notice.message}</div>
    {notice && <button type="button" onClick={() => {
      setHovered(false);
      setFocused(false);
      dismiss();
    }}>Dismiss</button>}
  </div>;
}

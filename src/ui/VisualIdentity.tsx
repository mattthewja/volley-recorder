import type { ReactNode } from "react";

export function CourtMark() {
  return <svg className="court-mark" viewBox="0 0 40 40" fill="none" aria-hidden="true">
    <rect x="1" y="1" width="38" height="38" rx="11" fill="currentColor" />
    <path d="M10 13h20v14H10zM20 13v14M15 13v14M25 13v14" stroke="var(--mark-line)" strokeWidth="1.5" />
    <circle cx="26" cy="11" r="3.5" fill="var(--mark-ball)" />
  </svg>;
}

const icons: Record<"record" | "raw" | "review" | "back" | "settings", ReactNode> = {
  record: <><circle cx="12" cy="12" r="8" /><circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" /></>,
  raw: <><rect x="4" y="4" width="16" height="16" rx="2" /><path d="M4 10h16M4 15h16M10 10v10" /></>,
  review: <><path d="M4 19h16M7 15v-4m5 4V6m5 9V9" /></>,
  back: <path d="m14 6-6 6 6 6M8 12h12" />,
  settings: <>
    <path d="M10 3h4l.5 2.5 2 .9 2.2-1.4 2.8 2.8-1.4 2.2.9 2 2.5.5v4l-2.5.5-.9 2 1.4 2.2-2.8 2.8-2.2-1.4-2 .9-.5 2.5h-4l-.5-2.5-2-.9-2.2 1.4L2.5 21l1.4-2.2-.9-2-2.5-.5v-4l2.5-.5.9-2-1.4-2.2L5.3 5l2.2 1.4 2-.9z"
      transform="translate(2 0) scale(.83)" />
    <circle cx="12" cy="12" r="3" />
  </>,
};

export function ViewIcon({ name }: { name: keyof typeof icons }) {
  return <svg className="view-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {icons[name]}
  </svg>;
}

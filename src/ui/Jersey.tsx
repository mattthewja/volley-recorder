import type { ComponentProps } from "react";

const outline = "M13 3c.8 2 2.7 3 5 3s4.2-1 5-3l6 2 5 6-5 4-2-2v14H9V13l-2 2-5-4 5-6z";

export function Jersey({ number, decorative = false }: { number: string | null; decorative?: boolean }) {
  return <svg className="jersey" viewBox="0 0 36 30" role={decorative ? undefined : "img"}
    aria-label={decorative ? undefined : number ? `Jersey ${number}` : "No jersey number"}
    aria-hidden={decorative || undefined}>
    {number && !decorative && <title>Jersey {number}</title>}
    <path d={outline} />
    <text x="18" y="22" textLength={number && number.length > 1 ? 16 : undefined}
      lengthAdjust="spacingAndGlyphs">{number ?? "–"}</text>
  </svg>;
}

export function JerseyInput(props: Omit<ComponentProps<"input">, "type">) {
  return <span className="jersey-entry">
    <svg className="jersey" viewBox="0 0 36 30" aria-hidden="true"><path d={outline} /></svg>
    <input {...props} />
  </span>;
}

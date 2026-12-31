import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import type { DirectoryChange, RecordRemoval } from "../../desktop/contracts";
import type { RosterField, Season, YearOption } from "../../model/roster";
import { Jersey } from "../../ui/Jersey";
import { ActionPopover } from "../../ui/ActionPopover";
import { PositionBadge } from "../../ui/PositionBadge";
import { RemoveSeasonMembership } from "../players/RemoveSeasonMembership";
import { searchText } from "../players/playerSearch";
import { rosterFields } from "../players/rosterCopy";
import type { RosterPlayer } from "./seasonRosterFilters";

type Column = "player" | RosterField;
type Drag = {
  pointerId: number;
  startY: number;
  y: number;
  grabOffset: number;
  left: number;
  width: number;
  height: number;
  cellWidths: number[];
  centers: number[];
  started: boolean;
  playerId: number;
  before: number[];
  order: number[];
};
const columns: readonly [Column, string][] = [["player", "Player"], ...rosterFields];
const labels = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

export function openRosterRow(event: MouseEvent<HTMLTableRowElement>, busy: boolean, open: () => void) {
  if (!busy && event.target instanceof Element && !event.target.closest("button, dialog, [popover]")) open();
}

function move(ids: number[], from: number, to: number) {
  const next = [...ids];
  next.splice(to, 0, ...next.splice(from, 1));
  return next;
}

export function RosterDetailsTable({ season, roster, seasonOrder, yearOptions, positionColors, busy, onOpen, onEdit, onRemove, onReorder }: {
  season: Season;
  roster: RosterPlayer[];
  seasonOrder: number[];
  yearOptions: YearOption[];
  positionColors: ReadonlyMap<string, string>;
  busy: boolean;
  onOpen: (id: number) => void;
  onEdit: (id: number) => void;
  onRemove: (removal: RecordRemoval) => Promise<string | null>;
  onReorder: (change: Extract<DirectoryChange, { kind: "reorder_roster" }>) => Promise<string | null>;
}) {
  const [sort, setSort] = useState<{ column: Column; descending: boolean }>();
  const [preview, setPreview] = useState<number[]>();
  const [lifted, setLifted] = useState<Drag>();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const scroll = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLTableElement>(null);
  const drag = useRef<Drag | undefined>(undefined);
  const landing = useRef<{ current: Drag; commit: boolean; started: boolean } | undefined>(undefined);
  const overlay = useRef<HTMLTableElement>(null);
  const positions = useRef<Map<HTMLTableRowElement, number> | undefined>(undefined);
  const locked = busy || saving;

  const visibleIds = roster.map(({ player }) => player.id);
  const byId = new Map(roster.map((row) => [row.player.id, row]));
  const yearRanks = new Map(yearOptions.map(({ name }, index) => [name, index]));
  const liftedRow = lifted && byId.get(lifted.playerId);
  const rows = sort ? [...roster].sort((a, b) => {
    const left = sort.column === "player" ? a.label : a.details[sort.column];
    const right = sort.column === "player" ? b.label : b.details[sort.column];
    if (left == null || right == null) return Number(left == null) - Number(right == null);
    const yearOrder = sort.column === "year"
      ? (yearRanks.get(left) ?? yearRanks.size) - (yearRanks.get(right) ?? yearRanks.size)
      : 0;
    return (sort.descending ? -1 : 1) * (yearOrder || labels.compare(left, right));
  }) : (preview ?? visibleIds).flatMap((id) => {
    const row = byId.get(id);
    return row ? [row] : [];
  });

  function tableRows() {
    return Array.from(table.current?.tBodies[0]?.rows ?? []);
  }

  function capturePositions() {
    positions.current = new Map(tableRows().map((row) => [row, row.getBoundingClientRect().top]));
  }

  useLayoutEffect(() => {
    const previous = positions.current;
    positions.current = undefined;
    if (!previous || !table.current) return;
    const duration = parseFloat(getComputedStyle(table.current).getPropertyValue("--control-motion"));
    for (const row of tableRows()) {
      for (const animation of row.getAnimations()) animation.cancel();
      if (row.dataset.gap) continue;
      const top = row.getBoundingClientRect().top;
      const offset = (previous.get(row) ?? top) - top;
      if (offset && duration) row.animate(
        [{ transform: `translateY(${offset}px)` }, { transform: "translateY(0)" }],
        { duration, easing: "cubic-bezier(0.2, 0.75, 0.25, 1)" },
      );
    }
  });

  useLayoutEffect(() => {
    if (!lifted || !overlay.current || !table.current) return;
    const floating = overlay.current;
    const top = lifted.y - lifted.grabOffset;
    floating.style.transform = `translateY(${top}px)`;

    const drop = landing.current;
    if (!drop || drop.started) return;
    drop.started = true;
    const slot = table.current.querySelector("[data-gap]");
    const duration = parseFloat(getComputedStyle(table.current).getPropertyValue("--control-motion"));
    const finish = () => {
      if (!floating.isConnected) return;
      landing.current = undefined;
      setLifted(undefined);
      if (drop.commit && drop.current.before.some((id, index) => id !== drop.current.order[index])) {
        void saveOrder(drop.current.before, drop.current.order, drop.current.playerId);
      } else {
        setPreview(undefined);
      }
    };
    if (!slot || !duration) {
      finish();
      return;
    }
    const end = slot.getBoundingClientRect().top;
    const motion = floating.animate([
      { transform: `translateY(${top}px)` },
      { transform: `translateY(${end}px)` },
    ], { duration, easing: "cubic-bezier(0.2, 0.75, 0.25, 1)", fill: "forwards" });
    motion.onfinish = finish;
  });

  async function saveOrder(before: number[], after: number[], playerId: number) {
    if (before.every((id, index) => id === after[index])) return;
    setError("");
    setMessage("");
    setSaving(true);
    const visible = new Set(before);
    let index = 0;
    const updated = seasonOrder.map((id) => visible.has(id) ? after[index++] : id);
    const failure = await onReorder({ kind: "reorder_roster", season_id: season.id, before: seasonOrder, after: updated });
    if (failure) {
      capturePositions();
      setError(failure);
    } else {
      const label = byId.get(playerId)?.label;
      setMessage(`${label} moved to position ${after.indexOf(playerId) + 1} of ${after.length} in the current view.`);
    }
    setPreview(undefined);
    setSaving(false);
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>, playerId: number) {
    if (!event.isPrimary || event.button !== 0 || locked || sort || drag.current || lifted || !table.current) return;
    const row = event.currentTarget.closest("tr");
    if (!row) return;
    const bounds = row.getBoundingClientRect();
    event.preventDefault();
    event.currentTarget.focus();
    scroll.current?.setPointerCapture(event.pointerId);
    drag.current = {
      pointerId: event.pointerId, playerId, startY: event.clientY, y: event.clientY,
      grabOffset: event.clientY - bounds.top, left: bounds.left, width: bounds.width, height: bounds.height,
      cellWidths: Array.from(row.cells, (cell) => cell.getBoundingClientRect().width),
      centers: tableRows().map((item) => item.offsetTop + item.offsetHeight / 2),
      started: false,
      before: visibleIds, order: visibleIds,
    };
  }

  function dragRow(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    current.y = event.clientY;
    if (!current.started) {
      if (Math.abs(event.clientY - current.startY) < 4) return;
      current.started = true;
      setLifted(current);
    }
    if (overlay.current) overlay.current.style.transform = `translateY(${current.y - current.grabOffset}px)`;
    reorderAtPointer(current);
  }

  function reorderAtPointer(current: Drag) {
    if (!table.current) return;
    const center = current.y - current.grabOffset + current.height / 2 - table.current.getBoundingClientRect().top;
    const origin = current.before.indexOf(current.playerId);
    const slot = current.centers.findIndex((midpoint) => center < midpoint);
    const to = slot < 0 ? current.centers.length : slot;
    const from = current.order.indexOf(current.playerId);
    // Keep hit targets fixed while the gap and surrounding rows animate.
    const next = to <= origin ? to : to - 1;
    if (next === from) return;
    capturePositions();
    current.order = move(current.order, from, next);
    setPreview(current.order);
  }

  useEffect(() => {
    if (!lifted) return;
    let frame: number;
    function scrollNearEdge() {
      const current = drag.current;
      const bounds = table.current?.getBoundingClientRect();
      if (!current || !bounds) return;
      const edge = 48;
      const bottom = window.innerHeight - edge;
      const delta = current.y < edge && bounds.top < edge ? -12 :
        current.y > bottom && bounds.bottom > bottom ? 12 : 0;
      if (delta) {
        const previousY = window.scrollY;
        window.scrollBy(0, delta);
        if (window.scrollY !== previousY) reorderAtPointer(current);
      }
      frame = window.requestAnimationFrame(scrollNearEdge);
    }
    frame = window.requestAnimationFrame(scrollNearEdge);
    function cancel(event: KeyboardEvent) {
      if (event.key !== "Escape" || !drag.current) return;
      event.preventDefault();
      endDrag(drag.current.pointerId, false);
    }
    window.addEventListener("keydown", cancel);
    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("keydown", cancel);
    };
  }, [lifted]);

  function endDrag(pointerId: number, commit: boolean) {
    const current = drag.current;
    if (!current || current.pointerId !== pointerId) return;
    drag.current = undefined;
    if (current.started) {
      capturePositions();
      landing.current = { current, commit, started: false };
      setPreview([...(commit ? current.order : current.before)]);
    }
    if (scroll.current?.hasPointerCapture(pointerId)) scroll.current.releasePointerCapture(pointerId);
  }

  return <>
    <div className="toolbar roster-order-toolbar">
      <button type="button" aria-pressed={!sort} disabled={locked || Boolean(lifted)}
        onClick={() => { capturePositions(); setSort(undefined); }}>Custom order</button>
    </div>
    {error && <p className="error" role="alert">{error}</p>}
    {message && <p className="sr-only" role="status">{message}</p>}
    {!rows.length ? <p>No players match the roster filters.</p> :
      <div ref={scroll} className="grid-scroll roster-table roster-detail-grid" tabIndex={0} role="region" aria-label="Season roster"
        onPointerMove={dragRow} onPointerUp={(event) => endDrag(event.pointerId, true)}
        onPointerCancel={(event) => endDrag(event.pointerId, false)}
        onLostPointerCapture={(event) => endDrag(event.pointerId, false)}>
        <table ref={table} aria-label="Season roster">
          <thead><tr>{columns.map(([column, label]) =>
            <th key={column} scope="col" aria-sort={sort?.column === column ? sort.descending ? "descending" : "ascending" : undefined}>
              <button type="button" disabled={locked || Boolean(lifted)} onClick={() => {
                capturePositions();
                setSort({ column, descending: sort?.column === column && !sort.descending });
              }}>{label}{sort?.column === column && <span aria-hidden="true"> {sort.descending ? "↓" : "↑"}</span>}</button>
            </th>)}
            <th className="roster-row-tools" scope="col"><span className="sr-only">Actions</span></th>
          </tr></thead>
          <tbody>{rows.map((row) => <tr key={row.player.id} className="roster-clickable-row"
            data-gap={lifted?.playerId === row.player.id || undefined}
            onClick={(event) => openRosterRow(event, locked || Boolean(lifted), () => onOpen(row.player.id))}>
            <th scope="row">
              <div className="roster-row-name">
                <button type="button" className="roster-drag-handle" aria-label={`Move ${row.label}`}
                  aria-keyshortcuts="ArrowUp ArrowDown"
                  disabled={Boolean(sort) || visibleIds.length < 2} aria-disabled={locked || undefined}
                  onPointerDown={(event) => startDrag(event, row.player.id)}
                  onKeyDown={(event) => {
                    const from = visibleIds.indexOf(row.player.id);
                    const to = event.key === "ArrowUp" ? from - 1 : event.key === "ArrowDown" ? from + 1 : from;
                    if (to === from) return;
                    event.preventDefault();
                    if (to < 0 || to >= visibleIds.length || locked || drag.current || lifted) return;
                    capturePositions();
                    const after = move(visibleIds, from, to);
                    setPreview(after);
                    void saveOrder(visibleIds, after, row.player.id);
                  }}>
                  <GripIcon />
                </button>
                <button className="text-button" disabled={locked || Boolean(lifted)} onClick={() => onOpen(row.player.id)}>{row.label}</button>
                {row.player.archived && <small>Archived</small>}
              </div>
            </th>
            <RosterFields row={row} positionColors={positionColors} />
            <td className="roster-row-tools"><RemoveSeasonMembership playerId={row.player.id} playerLabel={row.label}
              season={season} busy={locked || Boolean(lifted)} onRemove={onRemove}
              renderTrigger={(open) => <ActionPopover label={`Actions for ${row.label}`} busy={locked || Boolean(lifted)}
                icon={<Ellipsis />} actions={[
                  { label: "Edit season details", run: () => onEdit(row.player.id) },
                  { label: "Remove from season roster…", run: open, destructive: true },
                ]} />} /></td>
          </tr>)}</tbody>
        </table>
      </div>}
    {lifted && liftedRow && createPortal(
      <table ref={overlay} className="roster-drag-overlay" aria-hidden="true"
        style={{ left: lifted.left, width: lifted.width }}>
        <colgroup>{lifted.cellWidths.map((width, index) => <col key={index} style={{ width }} />)}</colgroup>
        <tbody><tr style={{ height: lifted.height }}>
          <th><div className="roster-row-name"><span className="roster-drag-handle"><GripIcon /></span>
            <span className="text-button">{liftedRow.label}</span>{liftedRow.player.archived && <small>Archived</small>}
          </div></th>
          <RosterFields row={liftedRow} positionColors={positionColors} />
          <td className="roster-row-tools"><Ellipsis /></td>
        </tr></tbody>
      </table>, document.body)}
  </>;
}

function RosterFields({ row: { details }, positionColors }: { row: RosterPlayer; positionColors: ReadonlyMap<string, string> }) {
  return <>{rosterFields.map(([field]) => <td key={field}><span>
    {field === "jersey" && details.jersey ? <Jersey number={details.jersey} /> :
      field === "position" && details.position ? <PositionBadge position={details.position}
        color={positionColors.get(searchText(details.position))} /> : details[field] ?? "—"}
  </span></td>)}</>;
}

function GripIcon() {
  return <svg aria-hidden="true" viewBox="0 0 16 20" width="14" height="18" fill="currentColor">
    <circle cx="5" cy="4" r="1.3" /><circle cx="11" cy="4" r="1.3" />
    <circle cx="5" cy="10" r="1.3" /><circle cx="11" cy="10" r="1.3" />
    <circle cx="5" cy="16" r="1.3" /><circle cx="11" cy="16" r="1.3" />
  </svg>;
}

function Ellipsis() {
  return <svg aria-hidden="true" viewBox="0 0 20 20" width="18" height="18" fill="currentColor">
    <circle cx="4" cy="10" r="1.5" /><circle cx="10" cy="10" r="1.5" /><circle cx="16" cy="10" r="1.5" />
  </svg>;
}

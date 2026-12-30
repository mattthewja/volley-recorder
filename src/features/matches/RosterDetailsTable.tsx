import { useEffect, useId, useLayoutEffect, useRef, useState, type MouseEvent, type PointerEvent } from "react";
import type { DirectoryChange, RecordRemoval } from "../../desktop/contracts";
import type { RosterField, Season, YearOption } from "../../model/roster";
import { Jersey } from "../../ui/Jersey";
import { PositionBadge } from "../../ui/PositionBadge";
import { RemoveSeasonMembership } from "../players/RemoveSeasonMembership";
import { searchText } from "../players/playerSearch";
import { rosterFields } from "../players/rosterCopy";
import { RosterRowActions } from "./RosterRowActions";
import type { RosterPlayer } from "./seasonRosterFilters";

type Column = "player" | RosterField;
type Drag = { pointerId: number; startY: number; y: number; playerId: number; before: number[]; order: number[] };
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
  const [activeId, setActiveId] = useState<number>();
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const helpId = useId();
  const scroll = useRef<HTMLDivElement>(null);
  const table = useRef<HTMLTableElement>(null);
  const drag = useRef<Drag | undefined>(undefined);
  const positions = useRef<Map<HTMLTableRowElement, number> | undefined>(undefined);
  const locked = busy || saving;

  const visibleIds = roster.map(({ player }) => player.id);
  const byId = new Map(roster.map((row) => [row.player.id, row]));
  const yearRanks = new Map(yearOptions.map(({ name }, index) => [name, index]));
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
      const top = row.getBoundingClientRect().top;
      const offset = (previous.get(row) ?? top) - top;
      if (offset && duration) row.animate(
        [{ transform: `translateY(${offset}px)` }, { transform: "translateY(0)" }],
        { duration, easing: "cubic-bezier(0.2, 0.75, 0.25, 1)" },
      );
    }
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
    if (!event.isPrimary || event.button !== 0 || locked || sort || drag.current) return;
    event.preventDefault();
    event.currentTarget.focus();
    scroll.current?.setPointerCapture(event.pointerId);
    drag.current = { pointerId: event.pointerId, playerId, startY: event.clientY, y: event.clientY, before: visibleIds, order: visibleIds };
  }

  function dragRow(event: PointerEvent<HTMLDivElement>) {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    current.y = event.clientY;
    if (activeId === undefined && Math.abs(event.clientY - current.startY) < 4) return;
    setActiveId(current.playerId);
    reorderAtPointer(current);
  }

  function reorderAtPointer(current: Drag) {
    if (!table.current) return;
    const top = table.current.getBoundingClientRect().top;
    const rendered = tableRows();
    const slot = rendered.findIndex((row) => current.y < top + row.offsetTop + row.offsetHeight / 2);
    const to = slot < 0 ? rendered.length : slot;
    const from = current.order.indexOf(current.playerId);
    // A row changes places when the pointer crosses the next row's midpoint.
    const next = to <= from ? to : to - 1;
    if (next === from) return;
    capturePositions();
    current.order = move(current.order, from, next);
    setPreview(current.order);
  }

  useEffect(() => {
    if (activeId === undefined) return;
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
    return () => window.cancelAnimationFrame(frame);
  }, [activeId]);

  function endDrag(pointerId: number, commit: boolean) {
    const current = drag.current;
    if (!current || current.pointerId !== pointerId) return;
    drag.current = undefined;
    setActiveId(undefined);
    if (commit && current.order !== current.before && current.before.some((id, index) => id !== current.order[index])) {
      void saveOrder(current.before, current.order, current.playerId);
    } else {
      capturePositions();
      setPreview(undefined);
    }
    if (scroll.current?.hasPointerCapture(pointerId)) scroll.current.releasePointerCapture(pointerId);
  }

  return <>
    <div className="toolbar roster-order-toolbar">
      <button type="button" aria-pressed={!sort} disabled={locked || activeId !== undefined}
        onClick={() => { capturePositions(); setSort(undefined); }}>Custom order</button>
      <small id={helpId}>{sort ? "Return to Custom order to move players." : "Drag the handle or use ↑ and ↓ on it to move a player."}</small>
    </div>
    {error && <p className="error" role="alert">{error}</p>}
    {message && <p className="sr-only" role="status">{message}</p>}
    {!rows.length ? <p>No players match the roster filters.</p> :
      <div ref={scroll} className="grid-scroll roster-table roster-detail-grid" tabIndex={0} role="region" aria-label="Season roster"
        onPointerMove={dragRow} onPointerUp={(event) => endDrag(event.pointerId, true)}
        onPointerCancel={(event) => endDrag(event.pointerId, false)}
        onLostPointerCapture={(event) => endDrag(event.pointerId, false)}
        onKeyDown={(event) => {
          if (event.key === "Escape" && drag.current) endDrag(drag.current.pointerId, false);
        }}>
        <table ref={table} aria-label="Season roster">
          <thead><tr>{columns.map(([column, label]) =>
            <th key={column} scope="col" aria-sort={sort?.column === column ? sort.descending ? "descending" : "ascending" : undefined}>
              <button type="button" disabled={locked || activeId !== undefined} onClick={() => {
                capturePositions();
                setSort({ column, descending: sort?.column === column && !sort.descending });
              }}>{label}{sort?.column === column && <span aria-hidden="true"> {sort.descending ? "↓" : "↑"}</span>}</button>
            </th>)}
            <th className="roster-row-tools" scope="col"><span className="sr-only">Actions</span></th>
          </tr></thead>
          <tbody>{rows.map(({ player, label, details }) => <tr key={player.id} className="roster-clickable-row"
            data-moving={activeId === player.id || undefined} onClick={(event) => openRosterRow(event, locked, () => onOpen(player.id))}>
            <th scope="row">
              <div className="roster-row-name">
                <button type="button" className="roster-drag-handle" aria-label={`Move ${label}`} aria-describedby={helpId}
                  disabled={Boolean(sort) || visibleIds.length < 2} aria-disabled={locked || undefined}
                  onPointerDown={(event) => startDrag(event, player.id)}
                  onKeyDown={(event) => {
                    const from = visibleIds.indexOf(player.id);
                    const to = event.key === "ArrowUp" ? from - 1 : event.key === "ArrowDown" ? from + 1 : from;
                    if (to === from) return;
                    event.preventDefault();
                    if (to < 0 || to >= visibleIds.length || locked || drag.current) return;
                    capturePositions();
                    const after = move(visibleIds, from, to);
                    setPreview(after);
                    void saveOrder(visibleIds, after, player.id);
                  }}>
                  <svg aria-hidden="true" viewBox="0 0 16 20" width="14" height="18" fill="currentColor">
                    <circle cx="5" cy="4" r="1.3" /><circle cx="11" cy="4" r="1.3" />
                    <circle cx="5" cy="10" r="1.3" /><circle cx="11" cy="10" r="1.3" />
                    <circle cx="5" cy="16" r="1.3" /><circle cx="11" cy="16" r="1.3" />
                  </svg>
                </button>
                <button className="text-button" disabled={locked} onClick={() => onOpen(player.id)}>{label}</button>
                {player.archived && <small>Archived</small>}
              </div>
            </th>
            {rosterFields.map(([field]) => <td key={field}>
              {field === "jersey" && details.jersey ? <Jersey number={details.jersey} /> :
                field === "position" && details.position ? <PositionBadge position={details.position}
                  color={positionColors.get(searchText(details.position))} /> : details[field] ?? "—"}
            </td>)}
            <td className="roster-row-tools"><RemoveSeasonMembership playerId={player.id} playerLabel={label}
              season={season} busy={locked} onRemove={onRemove}
              renderTrigger={(open) => <RosterRowActions playerLabel={label} busy={locked}
                onEdit={() => onEdit(player.id)} onRemove={open} />} /></td>
          </tr>)}</tbody>
        </table>
      </div>}
  </>;
}

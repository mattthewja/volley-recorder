import { useEffect, useState, type CSSProperties } from "react";
import type { CourtPositions, LineupEdit, SetLineup } from "../../model/lineup";
import type { SetPlayer } from "../../model/recording";
import type { MatchRosterMember, Player, Role } from "../../model/roster";
import { Jersey } from "../../ui/Jersey";
import { ViewIcon } from "../../ui/VisualIdentity";
import { useLineupDrag } from "./useLineupDrag";

const courtOrder = [4, 3, 2, 5, 6, 1] as const;
const courtLocation = ["back right", "front right", "front middle", "front left", "back left", "back middle"];

type Props = {
  lineup: SetLineup;
  players: SetPlayer[];
  directory: Player[];
  matchRoster: MatchRosterMember[];
  roles: Role[];
  selectedId: number | null;
  busy: boolean;
  onSelect: (id: number) => void;
  onEdit: (edit: LineupEdit) => Promise<string | null>;
};

type Card = { name: string; jersey: string | null; position: string | null; shortPosition: string | null; color: string | null };

function cardColor(card: Card | null): (CSSProperties & { "--role-color": string }) | undefined {
  return card?.color ? { "--role-color": card.color } : undefined;
}

function CardFace({ card }: { card: Card }) {
  return <>
    <Jersey number={card.jersey} decorative />
    <span className="court-player-name">{card.name}</span>
    {card.position && <span className="court-player-role" title={card.position}>{card.shortPosition ?? card.position}</span>}
  </>;
}

function cardDetails(card: Card) {
  return [card.jersey && `Jersey ${card.jersey}`, card.position].filter(Boolean).join(" · ");
}

export function LineupCourt({ lineup, players, directory, matchRoster, roles, selectedId, busy, onSelect, onEdit }: Props) {
  const [visible, setVisible] = useState(true);
  const [editing, setEditing] = useState(false);
  const [moving, setMoving] = useState<number>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const [swapToast, setSwapToast] = useState<number>();
  const [toastFocused, setToastFocused] = useState(false);
  const positions = lineup.current;
  const courtOccupied = positions.some(Boolean);
  const bench = players.filter(({ id, available }) => available && !positions.includes(id));
  const locked = busy || pending;

  useEffect(() => {
    if (swapToast === undefined || toastFocused) return;
    const timer = window.setTimeout(() => setSwapToast(undefined), 5000);
    return () => window.clearTimeout(timer);
  }, [swapToast, toastFocused]);

  function playerName(id: number | null) {
    if (id === null) return "Vacant";
    const player = directory.find((entry) => entry.id === id);
    if (!player) return `Player ${id}`;
    return players.some((other) => other.id !== id && other.name === player.name)
      ? `${player.name} · Player ${id}`
      : player.name;
  }

  function cardFor(id: number): Card {
    const member = matchRoster.find(({ player_id }) => player_id === id);
    const position = member?.position ?? null;
    const role = roles.find(({ name }) => name.toLowerCase() === position?.toLowerCase());
    return { name: playerName(id), jersey: member?.jersey ?? null, position,
      shortPosition: role?.short_name ?? null, color: role?.color ?? null };
  }

  async function save(edit: LineupEdit) {
    setPending(true);
    setError("");
    try {
      const failure = await onEdit(edit);
      if (failure) setError(failure);
      return !failure;
    } catch (failure) {
      setError(String(failure));
      return false;
    } finally {
      setPending(false);
    }
  }

  function endEditing() {
    setEditing(false);
    setMoving(undefined);
    setError("");
  }

  async function movePlayer(player: number, destination: number | null) {
    const source = positions.indexOf(player);
    if (destination === source || (destination === null && source < 0)) {
      setMoving(undefined);
      return;
    }
    const next: CourtPositions = [...positions];
    if (source >= 0) next[source] = destination === null ? null : positions[destination];
    if (destination !== null) next[destination] = player;
    if (await save({ kind: "current", positions: next })) {
      setMoving(undefined);
      setToastFocused(false);
      const swappedWithBench = source < 0 && destination !== null && positions[destination] !== null;
      setSwapToast(swappedWithBench ? lineup.revision : undefined);
    }
  }

  function dropPlayer(player: number, destination: string) {
    if (destination.startsWith("court:")) {
      void movePlayer(player, Number(destination.slice("court:".length)));
    } else if (positions.includes(player)) {
      if (destination === "bench") void movePlayer(player, null);
      else void movePlayer(Number(destination.slice("bench:".length)), positions.indexOf(player));
    }
  }

  const drag = useLineupDrag(editing, locked, dropPlayer);

  async function changeCourt(kind: "rotate" | "counter_rotate" | "undo_swap") {
    if (await save({ kind })) {
      setMoving(undefined);
      setSwapToast(undefined);
      setToastFocused(false);
    }
  }

  function selectOnCourt(index: number) {
    const player = positions[index];
    if (!editing) {
      if (player !== null) onSelect(player);
    } else if (moving !== undefined) {
      void movePlayer(moving, index);
    } else if (player !== null) {
      setMoving(player);
    }
  }

  function selectOnBench(player: number) {
    if (!editing) {
      onSelect(player);
    } else if (moving !== undefined && positions.includes(moving)) {
      void movePlayer(player, positions.indexOf(moving));
    } else {
      setMoving(moving === player ? undefined : player);
    }
  }

  return <section className="panel lineup-court" aria-labelledby="lineup-heading">
    <header className="section-heading">
      <h2 id="lineup-heading">Court lineup</h2>
      <button type="button" disabled={locked || editing} aria-expanded={visible}
        aria-controls="set-court" onClick={() => setVisible(!visible)}>{visible ? "Hide court" : "Show court"}</button>
    </header>
    <div id="set-court" hidden={!visible} data-lineup-editing={editing || undefined} {...drag.handlers}>
      <div className="toolbar court-tools">
        {editing ? <>
          <button type="button" className="primary" disabled={locked} onClick={endEditing}>Done</button>
          {moving !== undefined && positions.includes(moving) && <button type="button" disabled={locked}
            onClick={() => void movePlayer(moving, null)}>Move to bench</button>}
        </> : <>
          <button type="button" className={!courtOccupied ? "primary" : undefined}
            disabled={locked} onClick={() => setEditing(true)}>Edit lineup</button>
          {lineup.previous && !courtOccupied && <button type="button" disabled={locked}
            onClick={() => void save({ kind: "copy_previous" })}>Copy lineup from Set {lineup.previous.set_number}</button>}
        </>}
        <div className="court-turns" role="group" aria-label="Lineup controls">
          <button type="button" disabled={locked || !lineup.can_undo_swap} aria-label="Undo lineup swap" title="Undo lineup swap"
            onClick={() => void changeCourt("undo_swap")}><ViewIcon name="undo" /></button>
          <button type="button" disabled={locked || !courtOccupied} aria-label="Counter-rotate" title="Counter-rotate"
            onClick={() => void changeCourt("counter_rotate")}><ViewIcon name="counter-rotate" /></button>
          <button type="button" disabled={locked || !courtOccupied} aria-label="Rotate" title="Rotate clockwise"
            onClick={() => void changeCourt("rotate")}><ViewIcon name="rotate" /></button>
        </div>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="court-net" aria-hidden="true" />
      <div className="court-floor" data-editing={editing || undefined} role="group" aria-label="Six court positions">
        {courtOrder.map((position) => {
          const index = position - 1;
          const player = positions[index];
          const card = player === null ? null : cardFor(player);
          const details = card ? cardDetails(card) : "";
          return <button key={position} type="button" className="lineup-card court-position" data-vacant={player === null}
            style={cardColor(card)}
            data-lineup-player={player ?? undefined} data-lineup-drop={`court:${index}`}
            data-drop-active={drag.preview?.destination === `court:${index}`}
            disabled={locked || (editing ? player === null && moving === undefined : player === null)}
            aria-label={`Position ${position}, ${courtLocation[index]}: ${card?.name ?? "Vacant"}${details ? ` · ${details}` : ""}`}
            aria-pressed={player !== null && (editing ? player === moving : player === selectedId)}
            title={card ? [card.name, details].filter(Boolean).join(" · ") : "Vacant"} onClick={() => selectOnCourt(index)}>
            <span className="court-slot-number" aria-hidden="true">{position}</span>
            {card ? <CardFace card={card} /> : <span aria-hidden="true" className="court-vacant">+</span>}
          </button>;
        })}
      </div>
      <div className="court-bench" data-lineup-drop="bench" data-drop-active={drag.preview?.destination === "bench"}>
        <h3>Bench</h3>
        <div className="court-bench-players">
          {bench.map((player) => {
            const card = cardFor(player.id);
            const details = cardDetails(card);
            return <button type="button" key={player.id} className="lineup-card"
              style={cardColor(card)}
              data-lineup-player={player.id} data-lineup-drop={`bench:${player.id}`}
              data-drop-active={drag.preview?.destination === `bench:${player.id}`}
              aria-pressed={editing ? moving === player.id : selectedId === player.id}
              disabled={locked} aria-label={`${card.name} on bench${details ? ` · ${details}` : ""}`}
              title={[card.name, details].filter(Boolean).join(" · ")}
              onClick={() => selectOnBench(player.id)}><CardFace card={card} /></button>;
          })}
        </div>
      </div>
      {drag.preview && <span className="lineup-card lineup-drag-preview" aria-hidden="true"
        style={{ ...cardColor(cardFor(drag.preview.player)), left: drag.preview.x, top: drag.preview.y }}>
        <CardFace card={cardFor(drag.preview.player)} />
      </span>}
      {swapToast !== undefined && lineup.can_undo_swap && <div className="lineup-toast">
        <span role="status">Players swapped</span>
        <button type="button" disabled={locked} onFocus={() => setToastFocused(true)} onBlur={() => setToastFocused(false)}
          aria-label="Undo lineup swap from notification" onClick={() => void changeCourt("undo_swap")}>Undo</button>
      </div>}
    </div>
  </section>;
}

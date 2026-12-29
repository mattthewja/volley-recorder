import { useState } from "react";
import type { CourtPositions, LineupEdit, SetLineup } from "../../model/lineup";
import type { SetPlayer } from "../../model/recording";
import type { MatchRosterMember, Player, Role } from "../../model/roster";
import { Jersey } from "../../ui/Jersey";
import { useLineupDrag } from "./useLineupDrag";

const courtOrder = [4, 3, 2, 5, 6, 1] as const;
const courtLocation = ["back right", "front right", "front middle", "front left", "back left", "back middle"];
const changeLabels = {
  current: "Court positions changed",
  starting: "Starting lineup saved",
  copy: "Previous lineup copied",
  availability: "Unavailable players moved off court",
  rotate: "Rotated clockwise",
};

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

type Card = { name: string; jersey: string | null; position: string | null; shortPosition: string | null };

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
  const [editing, setEditing] = useState<"current" | "starting">();
  const [starting, setStarting] = useState<CourtPositions>();
  const [moving, setMoving] = useState<number>();
  const [pending, setPending] = useState(false);
  const [error, setError] = useState("");
  const positions = starting ?? lineup.current;
  const startingLineup = lineup.starting;
  const courtOccupied = lineup.current.some(Boolean);
  const bench = players.filter(({ id, available }) => available && !positions.includes(id));
  const locked = busy || pending;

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
    const shortPosition = roles.find(({ name }) => name.toLowerCase() === position?.toLowerCase())?.short_name ?? null;
    return { name: playerName(id), jersey: member?.jersey ?? null, position, shortPosition };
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
    setEditing(undefined);
    setStarting(undefined);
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
    if (editing === "starting") {
      setStarting(next);
      setMoving(undefined);
    } else if (await save({ kind: "current", positions: next })) {
      setMoving(undefined);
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

  const drag = useLineupDrag(editing !== undefined, locked, dropPlayer);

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
      <button type="button" disabled={locked || editing !== undefined} aria-expanded={visible}
        aria-controls="set-court" onClick={() => setVisible(!visible)}>{visible ? "Hide court" : "Show court"}</button>
    </header>
    <div id="set-court" hidden={!visible} data-lineup-editing={editing ?? undefined} {...drag.handlers}>
      <div className="toolbar court-tools">
        {editing === "starting" ? <>
          <button type="button" className="primary" disabled={locked} onClick={async () => {
            if (await save({ kind: "starting", positions })) endEditing();
          }}>Save starting lineup</button>
          <button type="button" disabled={locked} onClick={endEditing}>Cancel</button>
        </> : editing === "current" ? <>
          <button type="button" className="primary" disabled={locked} onClick={endEditing}>Done</button>
          {moving !== undefined && positions.includes(moving) && <button type="button" disabled={locked}
            onClick={() => void movePlayer(moving, null)}>Move to bench</button>}
        </> : <>
          <button type="button" className={!courtOccupied ? "primary" : undefined}
            disabled={locked} onClick={() => setEditing("current")}>Edit lineup</button>
          {startingLineup ? <button type="button" disabled={locked} onClick={() => {
            setStarting([...startingLineup]);
            setEditing("starting");
          }}>Edit starting lineup</button> :
            <button type="button" disabled={locked}
              onClick={() => void save({ kind: "starting", positions: lineup.current })}>Save starting lineup</button>}
          {lineup.previous && !courtOccupied && <button type="button" disabled={locked}
            onClick={() => void save({ kind: "copy_previous" })}>Copy lineup from Set {lineup.previous.set_number}</button>}
        </>}
        {editing !== "starting" && <button type="button" disabled={locked || !courtOccupied}
          onClick={async () => {
            if (await save({ kind: "rotate" })) setMoving(undefined);
          }}>Rotate</button>}
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {editing && <p className="court-instructions" role="status">
        {moving !== undefined ? `${playerName(moving)} selected. Choose a position or a bench player.` :
          editing === "starting" ? "Drag a player or select a player, then a position. Save to keep the starting lineup." :
          "Drag a player or select a player, then a position. Each move saves immediately."}
      </p>}
      {!editing && <p className="court-instructions">Select a player to record. To move a player, choose Edit lineup or use Alt+drag.</p>}
      <div className="court-net" aria-hidden="true"><span>Net</span></div>
      <div className="court-floor" data-editing={editing ?? undefined} role="group" aria-label="Six court positions">
        {courtOrder.map((position) => {
          const index = position - 1;
          const player = positions[index];
          const card = player === null ? null : cardFor(player);
          const details = card ? cardDetails(card) : "";
          return <button key={position} type="button" className="lineup-card court-position" data-vacant={player === null}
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
        {bench.length ? <div className="court-bench-players">
          {bench.map((player) => {
            const card = cardFor(player.id);
            const details = cardDetails(card);
            return <button type="button" key={player.id} className="lineup-card"
              data-lineup-player={player.id} data-lineup-drop={`bench:${player.id}`}
              data-drop-active={drag.preview?.destination === `bench:${player.id}`}
              aria-pressed={editing ? moving === player.id : selectedId === player.id}
              disabled={locked} aria-label={`${card.name} on bench${details ? ` · ${details}` : ""}`}
              title={[card.name, details].filter(Boolean).join(" · ")}
              onClick={() => selectOnBench(player.id)}><CardFace card={card} /></button>;
          })}
        </div> : <p>No available players on the bench.</p>}
      </div>
      {drag.preview && <span className="lineup-card lineup-drag-preview" aria-hidden="true"
        style={{ left: drag.preview.x, top: drag.preview.y }}>
        <CardFace card={cardFor(drag.preview.player)} />
      </span>}
      {lineup.history.length > 0 && <details className="lineup-history">
        <summary>Lineup history</summary>
        <ol>
          {lineup.history.map((entry, index) => {
            const previous = entry.kind === "current" ?
              lineup.history.find((item, candidate) => candidate > index && item.kind !== "starting") : undefined;
            const changed = previous && entry.positions.flatMap((player, slot) => player !== previous.positions[slot] ? [slot] : []);
            const replacedAt = changed?.length === 1 ? changed[0] : undefined;
            const replaced = replacedAt === undefined ? null : previous?.positions[replacedAt];
            const incoming = replacedAt === undefined ? null : entry.positions[replacedAt];
            const label = replacedAt !== undefined && replaced && incoming ?
              `${playerName(incoming)} replaced ${playerName(replaced)} at position ${replacedAt + 1}` : changeLabels[entry.kind];
            return <li key={entry.id}>
              <strong>{label}</strong>
              <small><time dateTime={entry.saved_at}>{new Date(entry.saved_at).toLocaleString()}</time></small>
              <p>{entry.positions.map((player, slot) => player === null ? null : `${slot + 1}: ${playerName(player)}`)
                .filter(Boolean).join(" · ") || "All positions vacant"}</p>
            </li>;
          })}
        </ol>
      </details>}
    </div>
  </section>;
}

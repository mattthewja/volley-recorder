import { useRef, useState, type MouseEvent, type PointerEvent } from "react";

type DragPreview = { player: number; x: number; y: number; destination?: string };
type PointerDrag = { player: number; pointer: number; x: number; y: number; moved: boolean };

function destinationAt(root: HTMLElement, x: number, y: number) {
  const target = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-lineup-drop]");
  return target && root.contains(target) ? target.dataset.lineupDrop : undefined;
}

export function useLineupDrag(editing: boolean, locked: boolean, onDrop: (player: number, destination: string) => void) {
  const active = useRef<PointerDrag | undefined>(undefined);
  const blockClick = useRef(false);
  const [preview, setPreview] = useState<DragPreview>();

  function start(event: PointerEvent<HTMLDivElement>) {
    if (!event.isPrimary || event.button !== 0) return;
    blockClick.current = false;
    if (locked || (!editing && !event.altKey) || !(event.target instanceof Element)) return;
    const card = event.target.closest<HTMLButtonElement>("button[data-lineup-player]");
    if (!card || card.disabled) return;
    active.current = {
      player: Number(card.dataset.lineupPlayer), pointer: event.pointerId,
      x: event.clientX, y: event.clientY, moved: false,
    };
    card.setPointerCapture(event.pointerId);
  }

  function move(event: PointerEvent<HTMLDivElement>) {
    const drag = active.current;
    if (!drag || drag.pointer !== event.pointerId) return;
    if (!drag.moved && Math.hypot(event.clientX - drag.x, event.clientY - drag.y) < 5) return;
    drag.moved = true;
    const { clientX: x, clientY: y } = event;
    setPreview({ player: drag.player, x, y, destination: destinationAt(event.currentTarget, x, y) });
  }

  function reset(pointer: number) {
    const drag = active.current;
    if (!drag || drag.pointer !== pointer) return undefined;
    active.current = undefined;
    if (drag.moved) blockClick.current = true;
    setPreview(undefined);
    return drag;
  }

  function drop(event: PointerEvent<HTMLDivElement>) {
    const drag = reset(event.pointerId);
    if (!drag?.moved || locked) return;
    const destination = destinationAt(event.currentTarget, event.clientX, event.clientY);
    if (destination) onDrop(drag.player, destination);
  }

  function suppressClick(event: MouseEvent<HTMLDivElement>) {
    if (!blockClick.current || event.detail === 0) return;
    blockClick.current = false;
    event.preventDefault();
    event.stopPropagation();
  }

  return {
    preview,
    handlers: {
      onPointerDown: start,
      onPointerMove: move,
      onPointerUp: drop,
      onPointerCancel: (event: PointerEvent<HTMLDivElement>) => { reset(event.pointerId); },
      onLostPointerCapture: (event: PointerEvent<HTMLDivElement>) => { reset(event.pointerId); },
      onClickCapture: suppressClick,
    },
  };
}

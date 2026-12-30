import type { RecordRemoval } from "../../desktop/contracts";
import type { Season } from "../../model/roster";
import { ConfirmRemoval } from "../../ui/ConfirmRemoval";

export function RemoveSeasonMembership({ playerId, playerLabel, season, busy, onRemove }: {
  playerId: number;
  playerLabel: string;
  season: Season;
  busy: boolean;
  onRemove: (removal: RecordRemoval) => Promise<string | null>;
}) {
  return <ConfirmRemoval label="Remove from season roster…"
    accessibleLabel={`Remove from season roster: ${playerLabel}`}
    title={`Remove ${playerLabel} from ${season.name}?`}
    details="This removes their membership and season details. Their profile, existing match rosters, and recorded stats stay intact."
    confirmLabel="Remove from season roster" busy={busy}
    onConfirm={() => onRemove({ kind: "membership", player_id: playerId, season_id: season.id })} />;
}

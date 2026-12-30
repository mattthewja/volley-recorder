import type { ReactNode } from "react";
import type { RecordRemoval } from "../../desktop/contracts";
import type { Season } from "../../model/roster";
import { ConfirmRemoval } from "../../ui/ConfirmRemoval";
import { RecordActions } from "../../ui/RecordTable";

type MembershipActionProps = {
  playerId: number;
  playerLabel: string;
  season: Season;
  busy: boolean;
  onRemove: (removal: RecordRemoval) => Promise<string | null>;
};

export function MembershipRowActions({ onEdit, ...props }: MembershipActionProps & { onEdit: () => void }) {
  return <RemoveSeasonMembership {...props}
    renderTrigger={(open) => <RecordActions label={props.playerLabel} busy={props.busy} actions={[
      { label: "Edit season details", run: onEdit },
      { label: "Remove from season roster…", run: open, destructive: true },
    ]} />} />;
}

export function RemoveSeasonMembership({ playerId, playerLabel, season, busy, onRemove, renderTrigger }: MembershipActionProps & {
  renderTrigger?: (open: () => void) => ReactNode;
}) {
  return <ConfirmRemoval label="Remove from season roster…"
    accessibleLabel={`Remove from season roster: ${playerLabel}`}
    title={`Remove ${playerLabel} from ${season.name}?`}
    details="This removes their membership and season details. Their profile, existing match rosters, and recorded stats stay intact."
    confirmLabel="Remove from season roster" busy={busy} renderTrigger={renderTrigger}
    onConfirm={() => onRemove({ kind: "membership", player_id: playerId, season_id: season.id })} />;
}

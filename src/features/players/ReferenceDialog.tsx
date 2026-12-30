import { useState } from "react";
import { ActionDialog } from "../../ui/ActionDialog";
import { rosterFilterFields, rosterFilterOptions, type RosterFieldSelection } from "../matches/seasonRosterFilters";
import { PlayerFilterChoices } from "./PlayerFilterChoices";
import { RosterPlayerPicker, type RosterPickerData } from "./RosterPlayerPicker";
import type { ReferencePeers, ReferenceSelection } from "./referencePeers";

export function ReferenceDialog({ reference, onApply, onClose, ...data }: RosterPickerData & {
  reference: ReferenceSelection;
  onApply: (reference: ReferenceSelection) => void;
  onClose: () => void;
}) {
  const [mode, setMode] = useState(reference.mode);
  const [kind, setKind] = useState(reference.peers.kind);
  const [selected, setSelected] = useState<RosterFieldSelection>(reference.peers.kind === "roster" ? reference.peers.selected : {});
  const [ids, setIds] = useState(reference.peers.kind === "players" ? reference.peers.ids : []);
  const groupSelected = Object.values(selected).some((values) => values.length > 0);

  return <ActionDialog title="Reference" className="player-picker-dialog" submitLabel="Apply" onClose={onClose}
    disabled={mode !== "none" && kind === "roster" && !groupSelected}
    onSave={async () => {
      const peers: ReferencePeers = kind === "roster" && groupSelected ? { kind, selected } :
        kind === "players" ? { kind, ids } : { kind: "all" };
      onApply({ mode, peers });
      return null;
    }}>
    <label>Reference statistic
      <select autoFocus value={mode} onChange={(event) => {
        const value = event.target.value;
        if (value === "mean" || value === "median" || value === "none") setMode(value);
      }}>
        <option value="mean">Mean</option><option value="median">Median</option><option value="none">None</option>
      </select>
    </label>
    {mode !== "none" && <>
      <label>Reference players
        <select value={kind} onChange={(event) => {
          const value = event.target.value;
          if (value === "all" || value === "roster" || value === "players") setKind(value);
        }}>
          <option value="all">All eligible players</option>
          <option value="roster">By season position or team role</option>
          <option value="players">Choose players</option>
        </select>
      </label>
      {kind === "roster" && <div className="toolbar player-filters" role="group" aria-label="Reference roster filters">
        {rosterFilterFields.filter(({ field }) => field !== "year").map((filter) => {
          const values = selected[filter.field] ?? [];
          return <PlayerFilterChoices key={filter.field} title={filter.title} selected={values}
            options={rosterFilterOptions(data.memberships, filter, values)}
            onChange={(values) => setSelected({ ...selected, [filter.field]: values })} />;
        })}
      </div>}
      {kind === "players" && <RosterPlayerPicker {...data} selected={ids} onChange={setIds} />}
    </>}
  </ActionDialog>;
}

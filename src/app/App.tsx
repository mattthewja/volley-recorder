import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { desktop } from "../desktop/client";
import type { DirectoryChange, Overview, RecordRemoval } from "../desktop/contracts";
import { MatchesPage } from "../features/matches/MatchesPage";
import { MatchWorkspace } from "../features/matches/MatchWorkspace";
import { SeasonEditor } from "../features/matches/SeasonEditor";
import { PlayerEditor, PlayerSummary } from "../features/players/PlayerDetails";
import { PlayerDirectory, PlayerManagement } from "../features/players/PlayerDirectory";
import { PlayerRoles, type RoleCatalog } from "../features/players/PlayerRoles";
import { PlayerReporting } from "../features/players/PlayerReporting";
import type { ReportSelection } from "../features/players/reportSelection";
import { historyForSet, type History } from "../features/recording/recording";
import { Settings } from "../features/settings/Settings";
import type { OpenSetRecording } from "../model/recording";
import type { Preferences } from "../model/preferences";
import { useTask } from "./useTask";
import { ActionDialog } from "../ui/ActionDialog";
import { CourtMark, ViewIcon } from "../ui/VisualIdentity";
import { prepareFeedback } from "../ui/feedback";

type DetailPage =
  | { kind: "season"; seasonId: number }
  | { kind: "player"; playerId: number; seasonId?: number; origin: "roster" | "directory";
    view: "summary" | "edit" | "compare"; fromSummary?: boolean; reportSelection?: ReportSelection };
type WorkspacePage = "matches" | "players" | "settings";

export function App() {
  const [data, setData] = useState<Overview>();
  const [seasonId, setSeasonId] = useState<number>();
  const [opened, setOpened] = useState<{ matchId: number; initial: OpenSetRecording | null }>();
  const [screen, setScreen] = useState<WorkspacePage | "roles">("matches");
  const [rolesFrom, setRolesFrom] = useState<"players" | "settings">("players");
  const [rolesDialog, setRolesDialog] = useState<RoleCatalog>();
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [restoreNotice, setRestoreNotice] = useState(false);
  const [preferencesDraft, setPreferencesDraft] = useState<Preferences>();
  const [pendingScreen, setPendingScreen] = useState<WorkspacePage>();
  const [detail, setDetail] = useState<DetailPage>();
  const { busy, error, setError, run } = useTask();
  const histories = useRef(new Map<number, History>());
  const activePage = screen === "roles" ? rolesFrom : screen;

  function navigate(page: WorkspacePage) {
    setRestoreNotice(false);
    if (activePage === "settings" && page !== "settings" && settingsDirty) {
      setPendingScreen(page);
      return;
    }
    if (page !== "settings") setPreferencesDraft(undefined);
    setScreen(page);
    setError("");
  }

  function openRoles(from: "players" | "settings") {
    setRolesFrom(from);
    setScreen("roles");
    setError("");
  }

  async function load() {
    const overview = await desktop.overview();
    setData(overview);
    return overview;
  }

  useEffect(() => { void run(async () => { await load(); }); }, []);
  const preferences = preferencesDraft ?? data?.preferences;
  useLayoutEffect(() => {
    if (!preferences) return;
    const root = document.documentElement;
    root.dataset.theme = preferences.theme;
    root.dataset.interfaceSize = preferences.interface_size;
    root.dataset.animations = String(preferences.animations);
  }, [preferences]);
  const sounds = preferences?.sounds;
  useEffect(() => {
    if (!sounds) return;
    window.addEventListener("pointerdown", prepareFeedback);
    window.addEventListener("keydown", prepareFeedback);
    return () => {
      window.removeEventListener("pointerdown", prepareFeedback);
      window.removeEventListener("keydown", prepareFeedback);
    };
  }, [sounds]);

  async function openMatch(matchId: number, setId?: number) {
    const initial = await desktop.openRecording(matchId, setId);
    if (initial) historyForSet(histories.current, initial.set.id);
    setOpened({ matchId, initial });
  }

  function openDetail(page?: DetailPage) {
    setError("");
    setDetail(page);
    window.scrollTo(0, 0);
  }

  async function changeDirectory(change: DirectoryChange) {
    let saved = false;
    await run(async () => {
      try {
        await desktop.changeDirectory(change);
      } catch (error) {
        if (change.kind === "copy_details" || change.kind === "copy_roster") await load().catch(() => undefined);
        throw error;
      }
      await load();
      saved = true;
    });
    return saved;
  }

  async function saveRoleChange(save: () => Promise<void>) {
    let failure: string | null = "The workspace is busy. Try again.";
    await run(async () => {
      try {
        await save();
        await load();
        failure = null;
      } catch (error) {
        failure = String(error);
      }
    });
    return failure;
  }

  async function removeRecord(removal: RecordRemoval) {
    let failure: string | null = "The workspace is busy. Try again.";
    await run(async () => {
      try {
        await desktop.removeRecord(removal);
      } catch (error) {
        failure = String(error);
        return;
      }
      failure = null;
      if (removal.kind === "player") {
        if (detail?.kind === "player" && detail.playerId === removal.player_id) setDetail(undefined);
        for (const history of histories.current.values()) {
          history.undo = history.undo.filter(({ playerIds }) => !playerIds.includes(removal.player_id));
          history.redo = history.redo.filter(({ playerIds }) => !playerIds.includes(removal.player_id));
        }
      } else if (removal.kind === "season" || removal.kind === "match") {
        const removedMatches = new Set(data?.matches.filter((match) =>
          removal.kind === "season" ? match.season_id === removal.season_id : match.id === removal.match_id,
        ).map(({ id }) => id));
        for (const set of data?.sets ?? []) {
          if (removedMatches.has(set.match_id)) histories.current.delete(set.id);
        }
      }
      await load();
    });
    return failure;
  }

  if (!data) return <main>
    <h1>Volley Recorder</h1>
    {error ? <><p className="error" role="alert">{error}</p>
      <button disabled={busy} onClick={() => void run(async () => { await load(); })}>Retry</button></> : <p role="status">Opening local database…</p>}
  </main>;

  const openMatchSummary = data.matches.find(({ id }) => id === opened?.matchId);
  if (opened && openMatchSummary) {
    return <MatchWorkspace key={opened.matchId} match={openMatchSummary} initial={opened.initial} overview={data}
      histories={histories.current} busy={busy} error={error} run={run} reload={load}
      clearError={() => setError("")} onBack={() => { setOpened(undefined); setError(""); }} />;
  }

  const season = data.seasons.find(({ id }) => id === seasonId) ?? data.seasons[0];
  const detailSeason = data.seasons.find(({ id }) => id === detail?.seasonId);
  const detailPlayer = detail?.kind === "player" ? data.players.find(({ id }) => id === detail.playerId) : undefined;
  const detailMembership = data.memberships.find(({ season_id, player_id }) =>
    season_id === detailSeason?.id && player_id === detailPlayer?.id,
  );
  return <main>
    {busy && <p role="status">Working…</p>}
    {restoreNotice && <p role="status">Database restored.</p>}
    {error && <p className="error" role="alert">{error}</p>}
    {detail?.kind === "season" && detailSeason && <SeasonEditor season={detailSeason} busy={busy}
      onSave={changeDirectory} onCancel={() => openDetail()} />}
    {detail?.kind === "player" && detailPlayer && detail.view !== "edit" && <>
      {detail.view === "summary" ? <>
        <button disabled={busy} onClick={() => openDetail()}>
          {detail.origin === "directory" ? "Back to players" : "Back to season roster"}
        </button>
        <PlayerSummary player={detailPlayer} players={data.players} season={detailSeason} membership={detailMembership} busy={busy}
          onEdit={() => openDetail({ ...detail, view: "edit", fromSummary: true })}
          onCompare={() => openDetail({ ...detail, view: "compare" })}
          onViewPlayer={(playerId) => openDetail({ ...detail, playerId })} />
        <PlayerManagement key={`${detailPlayer.id}:${detailSeason?.id}`} player={detailPlayer} overview={data}
          target={detailSeason} busy={busy} onChange={changeDirectory} onRemove={removeRecord} />
      </> : <>
        <button onClick={() => openDetail({ ...detail, view: "summary" })}>Back to player summary</button>
        <h1>Player comparison</h1>
      </>}
      <PlayerReporting player={detailPlayer} players={data.players} roles={data.roles} memberships={data.memberships} matches={data.matches}
        season={detailSeason} seasons={data.seasons}
        compare={detail.view === "compare"} initialSelection={detail.reportSelection} />
    </>}
    {detail?.kind === "player" && detailPlayer && detail.view === "edit" &&
      <PlayerEditor player={detailPlayer} season={detailSeason} membership={detailMembership} busy={busy}
         roles={data.roles} teamRoles={data.team_roles} onManageRoles={() => setRolesDialog("positions")}
         onManageTeamRoles={() => setRolesDialog("team_roles")}
        onSave={changeDirectory} onCancel={() => openDetail(detail.fromSummary ? { ...detail, view: "summary" } : undefined)} />}
    {detail && (detail.kind === "season" ? !detailSeason : !detailPlayer) &&
      <button disabled={busy} onClick={() => openDetail()}>Back</button>}
    <div hidden={detail !== undefined}>
      <header className="app-header">
        <div className="app-brand"><CourtMark /><h1>Volley Recorder</h1></div>
        <nav className="app-nav" aria-label="Workspace pages" data-active={activePage}>
          {([["matches", "Matches"], ["players", "Players"]] as const).map(([id, label]) =>
            <button key={id} aria-pressed={activePage === id} disabled={busy}
              onClick={() => navigate(id)}><ViewIcon name={id} />{label}</button>)}
          <button className="settings-entry" aria-label="Settings" title="Settings" aria-pressed={activePage === "settings"}
            disabled={busy} onClick={() => navigate("settings")}><ViewIcon name="settings" /></button>
        </nav>
      </header>
       {activePage === "settings" && <div hidden={screen !== "settings"}><Settings data={data} busy={busy}
         run={run} onRestored={(restored) => {
           histories.current.clear();
           setSeasonId(undefined);
           setPreferencesDraft(undefined);
           setSettingsDirty(false);
           setScreen("matches");
           setRestoreNotice(true);
           setData(restored);
         }}
        draft={preferencesDraft ?? data.preferences} onPreview={setPreferencesDraft}
        onRoles={() => openRoles("settings")} onDirtyChange={setSettingsDirty}
        onPreferences={async (next) => {
          let saved = false;
          await run(async () => {
            await desktop.savePreferences(next);
            setData((current) => current && { ...current, preferences: next });
            setPreferencesDraft(undefined);
            saved = true;
          });
          return saved;
        }}
        onShortcuts={async (shortcuts) => {
          let saved = false;
          await run(async () => {
            await desktop.saveShortcuts(shortcuts);
            setData((current) => current && { ...current, shortcuts });
            saved = true;
          });
          return saved;
        }} /></div>}
       {screen === "roles" && <PlayerRoles roles={data.roles} teamRoles={data.team_roles} busy={busy}
         onChange={(change) => saveRoleChange(() => desktop.changeRole(change))}
         onTeamRoleChange={(change) => saveRoleChange(() => desktop.changeTeamRole(change))}
        onBack={() => navigate(rolesFrom)} backLabel={rolesFrom === "settings" ? "Back to Settings" : "Back to Players"} />}
      {activePage === "players" && <div hidden={screen !== "players"}><PlayerDirectory overview={data} busy={busy}
         onRoles={() => openRoles("players")} onManageRoles={() => setRolesDialog("positions")}
        onOpen={(playerId) => openDetail({ kind: "player", playerId, view: "summary", origin: "directory" })}
        onCreated={(playerId) => void run(async () => {
          await load();
          openDetail({ kind: "player", playerId, view: "summary", origin: "directory" });
        })} /></div>}
      {screen === "matches" && <MatchesPage overview={data} season={season} busy={busy} run={run} reload={load}
        onSeason={setSeasonId} onOpen={openMatch} onRemove={removeRecord} onChange={changeDirectory}
        onEditSeason={(id) => { setSeasonId(id); openDetail({ kind: "season", seasonId: id }); }}
        onPlayerSummary={(playerId, seasonId, reportSelection) =>
          openDetail({ kind: "player", playerId, seasonId, reportSelection, view: "summary", origin: "roster" })}
        onEditPlayer={(playerId, seasonId) => openDetail({ kind: "player", playerId, seasonId, view: "edit", origin: "roster" })}
         onManageRoles={() => setRolesDialog("positions")} />}
    </div>
     {rolesDialog && <PlayerRoles modal initialCatalog={rolesDialog} roles={data.roles} teamRoles={data.team_roles} busy={busy}
       onChange={(change) => saveRoleChange(() => desktop.changeRole(change))}
       onTeamRoleChange={(change) => saveRoleChange(() => desktop.changeTeamRole(change))}
       onBack={() => setRolesDialog(undefined)} backLabel="Back to player form" />}
    {pendingScreen && <ActionDialog title="Discard Settings changes?" submitLabel="Discard changes"
      onClose={() => setPendingScreen(undefined)} onSave={async () => {
        setSettingsDirty(false);
        setPreferencesDraft(undefined);
        setScreen(pendingScreen);
        setError("");
        return null;
      }}>
      <p>Leave Settings without saving the changes you made?</p>
    </ActionDialog>}
  </main>;
}

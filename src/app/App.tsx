import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { desktop } from "../desktop/client";
import type { DirectoryChange, Overview, RecordRemoval } from "../desktop/contracts";
import { MatchWorkspace } from "../features/matches/MatchWorkspace";
import { SeasonEditor } from "../features/matches/SeasonEditor";
import { SeasonsOverview } from "../features/matches/SeasonsOverview";
import { SeasonWorkspace } from "../features/matches/SeasonWorkspace";
import { PlayerEditor, PlayerSummary } from "../features/players/PlayerDetails";
import { PlayerDirectory, PlayerProfileActions, PlayerSeasonDetails } from "../features/players/PlayerDirectory";
import { PlayerRoles, type RoleCatalog } from "../features/players/PlayerRoles";
import { PlayerReporting } from "../features/players/PlayerReporting";
import type { ReportSelection } from "../features/players/reportSelection";
import { historyForSet, type History } from "../features/recording/recording";
import { Settings } from "../features/settings/Settings";
import type { OpenSetRecording } from "../model/recording";
import type { Preferences } from "../model/preferences";
import { useTask } from "./useTask";
import { ActionDialog } from "../ui/ActionDialog";
import { PageBack } from "../ui/PageBack";
import { Toast, useToast } from "../ui/Toast";
import { CourtMark, ViewIcon } from "../ui/VisualIdentity";
import { prepareFeedback } from "../ui/feedback";

type DetailPage =
  | { kind: "season"; seasonId: number }
  | { kind: "player"; playerId: number; seasonId?: number; origin: "roster" | "directory";
    view: "summary" | "edit" | "compare"; editSeasonId?: number; fromSummary?: boolean; reportSelection?: ReportSelection };
type WorkspacePage = "seasons" | "players" | "settings";

export function App() {
  const [data, setData] = useState<Overview>();
  const [seasonId, setSeasonId] = useState<number>();
  const [opened, setOpened] = useState<{ matchId: number; initial: OpenSetRecording | null }>();
  const [screen, setScreen] = useState<WorkspacePage | "season" | "roles">("seasons");
  const [rolesFrom, setRolesFrom] = useState<WorkspacePage>("players");
  const [rolesDialog, setRolesDialog] = useState<RoleCatalog>();
  const [settingsDirty, setSettingsDirty] = useState(false);
  const [reorderingRoster, setReorderingRoster] = useState(false);
  const toast = useToast();
  const [preferencesDraft, setPreferencesDraft] = useState<Preferences>();
  const [pendingScreen, setPendingScreen] = useState<WorkspacePage>();
  const [detail, setDetail] = useState<DetailPage>();
  const { busy, error, setError, run } = useTask();
  const histories = useRef(new Map<number, History>());
  const activePage = screen === "roles" ? rolesFrom : screen === "season" ? "seasons" : screen;

  function navigate(page: WorkspacePage) {
    if (activePage === "settings" && page !== "settings" && settingsDirty) {
      setPendingScreen(page);
      return;
    }
    if (page !== "settings") setPreferencesDraft(undefined);
    if (page === "seasons") setSeasonId(undefined);
    setScreen(page);
    setError("");
  }

  function openRoles(from: WorkspacePage) {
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
      await persistDirectory(change);
      saved = true;
    });
    return saved;
  }

  function openSeason(id: number) {
    setSeasonId(id);
    setScreen("season");
    setError("");
    window.scrollTo(0, 0);
  }

  async function persistDirectory(change: DirectoryChange) {
    try {
      await desktop.changeDirectory(change);
    } catch (error) {
      if (change.kind === "copy_details" || change.kind === "copy_roster" || change.kind === "add_season_players" ||
        change.kind === "reorder_roster") {
        await load().catch(() => undefined);
      }
      throw error;
    }
    await load();
  }

  async function saveWithFeedback(save: () => Promise<void>) {
    let failure: string | null = "The workspace is busy. Try again.";
    await run(async () => {
      try {
        await save();
        failure = null;
      } catch (error) {
        failure = String(error);
      }
    });
    return failure;
  }

  function saveRoleChange(save: () => Promise<void>) {
    return saveWithFeedback(async () => {
      await save();
      await load();
    });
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
      if (removal.kind === "membership") {
        const player = data?.players.find(({ id }) => id === removal.player_id);
        const season = data?.seasons.find(({ id }) => id === removal.season_id);
        if (player && season) toast.notify(`${player.name} was removed from ${season.name}.`);
      }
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

  const season = data.seasons.find(({ id }) => id === seasonId);
  const showSeasons = screen === "seasons" || (screen === "season" && !season);
  const detailSeason = data.seasons.find(({ id }) => id === detail?.seasonId);
  const detailPlayer = detail?.kind === "player" ? data.players.find(({ id }) => id === detail.playerId) : undefined;
  const playerReturn = detail?.kind === "player" && detail.origin === "roster"
    ? "Back to season roster" : showSeasons ? "Back to all players" : "Back to players";
  const closeDetail = () => openDetail();
  let back: { label: string; onBack: () => void } | undefined;
  if (detail?.kind === "player" && (detail.view !== "edit" || !detailPlayer)) {
    back = detail.view === "compare" && detailPlayer
      ? { label: "Back to player summary", onBack: () => openDetail({ ...detail, view: "summary" }) }
      : { label: playerReturn, onBack: closeDetail };
  } else if (detail?.kind === "season" && !detailSeason) {
    back = { label: "Back to seasons", onBack: closeDetail };
  } else if (!detail && screen === "season" && season) {
    back = { label: "Back to seasons", onBack: () => navigate("seasons") };
  } else if (!detail && screen === "roles") {
    back = {
      label: { seasons: "Back to seasons", players: "Back to players", settings: "Back to Settings" }[rolesFrom],
      onBack: () => navigate(rolesFrom),
    };
  }
  const workspaceNav = <nav className="app-nav" aria-label="Workspace pages" data-active={activePage}>
    {([["seasons", "Seasons"], ["players", "Players"]] as const).map(([id, label]) =>
      <button key={id} aria-pressed={activePage === id} disabled={busy}
        onClick={() => navigate(id)}><ViewIcon name={id} />{label}</button>)}
    <button className="settings-entry" aria-label="Settings" title="Settings" aria-pressed={activePage === "settings"}
      disabled={busy} onClick={() => navigate("settings")}><ViewIcon name="settings" /></button>
  </nav>;
  return <main>
    {back && <PageBack key={back.label} {...back} disabled={busy} navigation={detail ? undefined : workspaceNav} />}
    {busy && <p className={reorderingRoster ? "sr-only" : undefined} role="status">Working…</p>}
    <Toast {...toast} />
    {error && <p className="error" role="alert">{error}</p>}
    {detail?.kind === "season" && detailSeason && <SeasonEditor season={detailSeason} busy={busy}
      onSave={changeDirectory} onCancel={() => openDetail()} />}
    {detail?.kind === "player" && detailPlayer && detail.view !== "edit" && <>
      {detail.view === "summary" ? <>
        <PlayerSummary player={detailPlayer} players={data.players} busy={busy}
          actions={<PlayerProfileActions player={detailPlayer} busy={busy} onChange={changeDirectory}
            onRemove={removeRecord} notify={toast.notify} />}
          onEdit={() => openDetail({ ...detail, view: "edit", fromSummary: true, editSeasonId: undefined })}
          onViewPlayer={(playerId) => openDetail({ ...detail, playerId, editSeasonId: undefined })} />
        <PlayerSeasonDetails key={`${detailPlayer.id}:${detailSeason?.id}`} player={detailPlayer} overview={data}
          initialSeasonId={detail.editSeasonId ?? detailSeason?.id} busy={busy} onChange={changeDirectory} onRemove={removeRecord}
          onEditSeason={(editSeasonId) => openDetail({ ...detail, view: "edit", fromSummary: true, editSeasonId })} />
      </> : <h1>Player comparison</h1>}
      <PlayerReporting player={detailPlayer} players={data.players} roles={data.roles} memberships={data.memberships} matches={data.matches}
        season={detailSeason} seasons={data.seasons}
        compare={detail.view === "compare"} initialSelection={detail.reportSelection}
        onCompare={(reportSelection) => openDetail({ ...detail, view: "compare", reportSelection })} />
    </>}
    {detail?.kind === "player" && detailPlayer && detail.view === "edit" &&
      <PlayerEditor key={detailPlayer.id} player={detailPlayer} seasons={data.seasons} initialSeasonId={detail.editSeasonId}
        memberships={data.memberships.filter(({ player_id }) => player_id === detailPlayer.id)} busy={busy}
         roles={data.roles} teamRoles={data.team_roles} yearOptions={data.year_options} onManageRoles={() => setRolesDialog("positions")}
         onManageTeamRoles={() => setRolesDialog("team_roles")}
         onManageYears={() => setRolesDialog("year_options")}
         onSave={async (change) => {
           const saved = await changeDirectory(change);
           if (saved) toast.notify("Player details saved.");
           return saved;
         }} onCancel={() => openDetail(detail.fromSummary ? { ...detail, view: "summary" } : undefined)} />}
    <div hidden={detail !== undefined}>
      {!back && <header className="app-header">
        <div className="app-brand"><CourtMark /><h1>Volley Recorder</h1></div>
        {workspaceNav}
      </header>}
       {activePage === "settings" && <div hidden={screen !== "settings"}><Settings data={data} busy={busy}
         run={run} onRestored={(restored) => {
           histories.current.clear();
           setSeasonId(undefined);
           setPreferencesDraft(undefined);
           setSettingsDirty(false);
            setScreen("seasons");
           toast.notify("Database restored.");
           setData(restored);
         }}
        draft={preferencesDraft ?? data.preferences} onPreview={setPreferencesDraft}
        onRoles={() => openRoles("settings")} onDirtyChange={setSettingsDirty}
         onPreferences={(next) => saveWithFeedback(async () => {
            await desktop.savePreferences(next);
            setData((current) => current && { ...current, preferences: next });
            setPreferencesDraft(undefined);
         })}
         onShortcuts={(shortcuts) => saveWithFeedback(async () => {
            await desktop.saveShortcuts(shortcuts);
            setData((current) => current && { ...current, shortcuts });
         })} /></div>}
       {screen === "roles" && <PlayerRoles roles={data.roles} teamRoles={data.team_roles} yearOptions={data.year_options} busy={busy}
         onChange={(change) => saveRoleChange(() => desktop.changeRole(change))}
         onTeamRoleChange={(change) => saveRoleChange(() => desktop.changeTeamRole(change))}
          onYearOptionChange={(change) => saveRoleChange(() => desktop.changeYearOption(change))} />}
       <div hidden={!showSeasons}>
         <SeasonsOverview overview={data} busy={busy} onOpen={openSeason} onRemove={removeRecord}
           onEdit={(id) => openDetail({ kind: "season", seasonId: id })}
           onCreated={(id) => void run(async () => {
             const fresh = await load();
             const created = fresh.seasons.find(({ id: seasonId }) => seasonId === id);
             if (created) toast.notify(`${created.name} was created.`);
           })} />
       </div>
       {activePage !== "settings" && <div hidden={screen !== "players" && !showSeasons}><PlayerDirectory overview={data} busy={busy}
         heading={showSeasons ? "All players" : "Players"}
           onRoles={() => openRoles(showSeasons ? "seasons" : "players")} onManageRoles={() => setRolesDialog("positions")}
         onOpen={(playerId) => openDetail({ kind: "player", playerId, view: "summary", origin: "directory" })}
         onEdit={(playerId) => openDetail({ kind: "player", playerId, view: "edit", origin: "directory" })}
        onCreated={(playerId) => void run(async () => {
          await load();
          openDetail({ kind: "player", playerId, view: "summary", origin: "directory" });
         })} /></div>}
       {screen === "season" && season && <SeasonWorkspace key={season.id}
         overview={data} season={season} busy={busy} run={run} reload={load}
           onOpen={openMatch} onRemove={removeRecord} notify={toast.notify}
          onChange={async (change) => {
            if (change.kind !== "reorder_roster") return saveWithFeedback(() => persistDirectory(change));
            setReorderingRoster(true);
            try {
              return await saveWithFeedback(() => persistDirectory(change));
            } finally {
              setReorderingRoster(false);
            }
          }}
        onPlayerSummary={(playerId, seasonId, reportSelection) =>
          openDetail({ kind: "player", playerId, seasonId, reportSelection, view: "summary", origin: "roster" })}
         onEditPlayer={(playerId, seasonId) => openDetail({ kind: "player", playerId, seasonId, editSeasonId: seasonId, view: "edit", origin: "roster" })}
         onManageRoles={() => setRolesDialog("positions")} onManageYears={() => setRolesDialog("year_options")} />}
    </div>
       {rolesDialog && <PlayerRoles initialCatalog={rolesDialog} roles={data.roles} teamRoles={data.team_roles} yearOptions={data.year_options} busy={busy}
        onChange={(change) => saveRoleChange(() => desktop.changeRole(change))}
        onTeamRoleChange={(change) => saveRoleChange(() => desktop.changeTeamRole(change))}
        onYearOptionChange={(change) => saveRoleChange(() => desktop.changeYearOption(change))}
         onClose={() => setRolesDialog(undefined)} />}
    {pendingScreen && <ActionDialog title="Discard Settings changes?" submitLabel="Discard changes"
      onClose={() => setPendingScreen(undefined)} onSave={async () => {
         setSettingsDirty(false);
         setPreferencesDraft(undefined);
         if (pendingScreen === "seasons") setSeasonId(undefined);
        setScreen(pendingScreen);
        setError("");
        return null;
      }}>
      <p>Leave Settings without saving the changes you made?</p>
    </ActionDialog>}
  </main>;
}

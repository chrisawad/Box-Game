import { createComputerTurn } from "./computer-turn";
import { renderLobby } from "./screens/lobby";
import { onlineScreen, type Screen, type Match, type Prefs, type RoomAction } from "./screen";
import { renderGame, canRematch, rematchHint, titleOf } from "./screens/board";
import { renderSettings, roomFields } from "./screens/setup";
import "./style.css";
import { setupUpdates } from "./update";
import {
  colors,
  finished,
  fresh,
  initials,
  other,
  place,
  score,
  validPlayer,
  validSize,
  validState,
  type Color,
  type Mode,
  type Side,
  type Size,
  type State,
} from "./game";
import { esc, fallbackArt, frame, icon } from "./ui";
import { setupInstall } from "./install";
import { createWinCelebration } from "./celebration";
import { createWinAudio } from "./win-audio";
import type { Session } from "./online";
import { clearRoom, codes, roomStore, waitingHost } from "./room-storage";
import { inviteParameter, inviteURL, shareInvite } from "@chrisawad/multiplayer/invite";
import { roomFailure, roomMessages } from "./room-feedback";
const { isRoomCode } = codes;
const publicGameURL = "https://boxes.chrisawad.com/";
const publicRoomURL = (code: string) => inviteURL(code, publicGameURL, "fragment");

const $ = <T extends HTMLElement = HTMLElement>(s: string) =>
  document.querySelector<T>(s)!;
const app = $("#app"),
  dialog = $<HTMLDialogElement>("#dialog");
function read<T>(key: string): T | undefined {
  try {
    return (
      JSON.parse(localStorage.getItem("box-game." + key) ?? "null") ?? undefined
    );
  } catch {
    return undefined;
  }
}
function save(key: string, data: unknown) {
  try {
    localStorage.setItem("box-game." + key, JSON.stringify(data));
  } catch {
    /* Private browsing still supports a full match. */
  }
}
const defaults: Prefs = {
  mode: "solo",
  size: { columns: 4, rows: 4 },
  players: {
    Player1: { initials: "P1", color: "Purple" },
    Player2: { initials: "P2", color: "Orange" },
  },
  sound: true,
};
const stored = read<Prefs>("prefs");
const prefs =
  stored &&
  typeof stored.sound === "boolean" &&
  validSize(stored.size) &&
  ["local", "online", "solo"].includes(stored.mode) &&
  validPlayer(stored.players?.Player1) &&
  validPlayer(stored.players?.Player2)
    ? stored
    : defaults;
const persist = () => save("prefs", prefs);
let screen: Screen = { kind: "setup" };
let room: Session | undefined;
const incomingCode = inviteParameter(new URL(location.href));
const hasInvite = incomingCode !== undefined;
// Re-enter the normal invite flow if a link changes only this document's fragment.
window.addEventListener("hashchange", () => {
  const fragment = new URLSearchParams(location.hash.slice(1));
  if (fragment.has("room") || fragment.get("from") === "games-dashboard") location.reload();
});
// Keep an invited guest's refresh quiet after joining removes the invite.
const inviteVisit = hasInvite || history.state?.boxGameInvite === true;
const resumeCode = history.state?.setupAfterUpdate ? undefined : savedMatchCode(hasInvite ? incomingCode : undefined);
const peerSave = !history.state?.setupAfterUpdate && (resumeCode || (!hasInvite && (roomStore.readMatch() || waitingHost.read())));
let previousMode: "solo" | "local" = prefs.mode === "local" ? "local" : "solo";
let roomAction: RoomAction = hasInvite ? "join" : "create";
if (hasInvite) prefs.mode = "online";
let joinCode = incomingCode && isRoomCode(incomingCode) ? incomingCode : "",
  working = false,
  artOff: (() => void) | undefined;
let focusEdge = "",
  roomGeneration = 0;
let context: AudioContext | undefined;
const music = createWinAudio();
let celebrate: ReturnType<typeof createWinCelebration> | undefined;
const announce = (m: string) => {
  $("#announcement").textContent = m;
};
const notify = (m: string) => {
  const feedback = document.querySelector("#room-feedback");
  $("#notice").textContent = feedback ? "" : m;
  if (feedback) feedback.textContent = m;
  announce(m);
};
function unlock() {
  if (!prefs.sound) return;
  try {
    context ??= new AudioContext();
    if (context.state === "suspended") void context.resume().catch(() => {});
  } catch {
    /* silent device */
  }
}
function note(capture: boolean) {
  if (!context || !prefs.sound || context.state !== "running") return;
  const osc = context.createOscillator(),
    vol = context.createGain(),
    t = context.currentTime;
  osc.type = "sine";
  osc.frequency.setValueAtTime(capture ? 510 : 265, t);
  osc.frequency.exponentialRampToValueAtTime(capture ? 760 : 190, t + 0.09);
  vol.gain.setValueAtTime(0.0001, t);
  vol.gain.exponentialRampToValueAtTime(0.07, t + 0.008);
  vol.gain.exponentialRampToValueAtTime(0.0001, t + 0.14);
  osc.connect(vol).connect(context.destination);
  osc.onended = () => {
    osc.disconnect();
    vol.disconnect();
  };
  osc.start(t);
  osc.stop(t + 0.15);
}
app.innerHTML =
  '<header><div class="brand"><img src="./icons/board-192.png" width="40" height="40" alt="">' +
  '<span>Box Game<span class="period">.</span></span></div><nav><button class="round" id="update" aria-label="Game update available" title="Game update available" aria-haspopup="dialog" aria-controls="dialog" hidden>' +
  icon("install") +
  '</button><button class="round" id="install" aria-label="Install Boxes" title="Install Boxes" aria-haspopup="dialog" aria-controls="dialog" hidden>' +
  icon("install") +
  '<span>Install</span></button><button class="plain share-button" data-action="share" aria-label="Share" title="Share">' +
  icon("share") + '<span>Share</span></button><button class="plain help-button" data-action="help" aria-label="How to play" title="How to play" aria-haspopup="dialog">' +
  icon("help") +
  '<span>How to play</span></button><button class="round" id="sound" data-action="sound"></button></nav></header><section id="surface"></section><footer><span id="notice" role="status"></span></footer>';
function soundUI() {
  const b = $("#sound");
  b.innerHTML = icon(prefs.sound ? "sound" : "mute");
  b.setAttribute("aria-label", prefs.sound ? "Mute sound" : "Enable sound");
  b.setAttribute("aria-pressed", String(prefs.sound));
}
soundUI();
function modal(title: string, body: string, className = "") {
  if (dialog.open) dialog.close();
  dialog.className = className;
  dialog.innerHTML = frame(title, body);
  dialog.showModal();
}
function close() {
  if (dialog.open) dialog.close();
}
dialog.addEventListener("close", () => {
  celebrate?.stop();
  music.stop();
});
dialog.addEventListener("click", (e) => {
  if (e.target === dialog) close();
});
const applyUpdate = setupUpdates({
  app, dialog, modal, close, leaveGame,
  mayOffer: () => !inviteVisit && !peerSave && !working && !room && screen.kind !== "online",
});
setupInstall(
  $<HTMLButtonElement>("#install"),
  dialog,
  publicGameURL,
  () => $<HTMLButtonElement>(".share-button").focus(),
);
function setupOptions() {
  return { prefs, previousMode, roomAction, joinCode, incomingCode };
}
// Reuse the same controls on rotation, including the live progress count and focus.
const compactLandscape = matchMedia("(orientation: landscape) and (max-height: 560px)");
function arrangeControls() {
  const short = compactLandscape.matches;
  const size = app.querySelector<HTMLElement>(".setup-layout .board-options");
  if (size) {
    const focused = size.querySelector<HTMLElement>(":focus");
    // The selector moves from New game to directly under the page title.
    const previous = size.querySelector(short ? "h3" : "h2");
    if (previous) {
      const title = document.createElement(short ? "h2" : "h3");
      title.textContent = previous.textContent;
      previous.replaceWith(title);
    }
    if (short) $(".quick-board").append(size);
    else $('[data-action="start"]').before(size);
    if (focused) focused.focus({ preventScroll: true });
  }
  const progress = app.querySelector<HTMLElement>(".progress-row");
  if (progress) {
    if (!short) $(".play-area").append(progress);
    else {
      const meta = $(".match-meta");
      meta.insertBefore(progress, meta.querySelector(".primary, .secondary"));
    }
  }
}
compactLandscape.addEventListener("change", arrangeControls);

function settings() {
  // A short screen places the size selector alongside the artwork.
  app.querySelector(".quick-board .board-options")?.remove();
  renderSettings($("#settings"), setupOptions(), savedMatchCode(hasInvite ? incomingCode : undefined));
  arrangeControls();
  setBusy(working);
}
function setBusy(value: boolean) {
  working = value;
  const el = $("#settings");
  if (el) {
    el.toggleAttribute("inert", value);
    el.setAttribute("aria-busy", String(value));
  }
}
const computer = createComputerTurn((state, edge) => {
  if (screen.match?.state === state) afterMove(place(state, edge), edge);
});
function setup() {
  screen = { kind: "setup" };
  artOff?.();
  artOff = undefined;
  computer.cancel();
  if (prefs.mode === "online") {
    $("#surface").innerHTML = '<section class="room-setup panel" aria-labelledby="online-title"><div id="settings"></div><p id="room-feedback"></p></section>';
    settings();
    return;
  }
  $("#surface").innerHTML =
    '<div class="setup-layout"><div class="quick-board"><div class="showcase"><div class="hero-copy"><h1>Dots <em>&amp;</em> boxes<span>.</span></h1><p>Connect the dots. Close a box to claim it.</p></div><div class="art" aria-hidden="true">' +
    fallbackArt() +
    '</div><div class="hero-foot">' +
    icon("grid") +
    ' <span>Claim the most boxes to win</span></div></div></div><section id="settings" class="panel" aria-label="Match setup"></section></div>';
  settings();
  const host = $(".art");
  void import("./art")
    .then((m) => {
      if (host.isConnected) artOff = m.mountTable(host);
    })
    .catch(() => {});
}
function game() {
  if (!screen.match) return;
  artOff?.();
  artOff = undefined;
  renderGame($("#surface"), screen.match, screen.view, focusEdge);
  arrangeControls();
}
function result() {
  const { match, view } = screen;
  if (!match) return;
  const m = match,
    a = score(m.state, "Player1"),
    b = score(m.state, "Player2");
  const won =
    m.mode === "local"
      ? a !== b
      : view
        ? view.seat === "Player1"
          ? a > b
          : b > a
        : a > b;
  const msg =
    esc(m.players.Player1.initials) +
    " " +
    a +
    " &nbsp;·&nbsp; " +
    esc(m.players.Player2.initials) +
    " " +
    b;
  modal(
    titleOf(m),
    '<div class="trophy">' +
      icon(a === b ? "grid" : "trophy") +
      '</div><p class="result-score">' +
      msg +
      "</p>" +
      '<p class="rematch-hint" role="status">' + rematchHint(view) + '</p>' +
      (canRematch(view)
        ? '<button class="primary" data-action="again">Play again</button>'
        : "") +
      '<button class="plain" data-action="close">View board</button><canvas class="confetti" aria-hidden="true"></canvas>',
  );
  dialog.className = "result-dialog";
  if (won) {
    celebrate = createWinCelebration($(".confetti"));
    celebrate.play();
    if (context && prefs.sound) music.play(context);
  }
}
function afterMove(next: State, key: string) {
  if (screen.kind !== "local" || next === screen.match.state) return;
  const { match } = screen;
  const captures =
    Object.keys(next.boxes).length - Object.keys(match.state.boxes).length;
  screen = { kind: "local", match: { ...match, state: next, last: key } };
  save("match", screen.match);
  game();
  note(captures > 0);
  if (finished(next)) {
    result();
    return;
  }
  scheduleAI();
}
function scheduleAI() {
  const { match } = screen;
  if (match?.mode === "solo" && match.state.currentPlayer === "Player2" && !finished(match.state))
    computer.schedule(match.state);
  else computer.cancel();
}
function startLocal() {
  close();
  clearRoom();
  const players = structuredClone(prefs.players);
  if (prefs.mode === "solo") players.Player2.initials = "CPU";
  const match = { mode: prefs.mode, players, state: fresh({ ...prefs.size }) };
  screen = { kind: "local", match };
  save("match", match);
  notify("");
  game();
}
async function online(
  action: RoomAction | "restore",
  code = joinCode,
) {
  if (working) return;
  setBusy(true);
  notify({
    create: "Creating your room…",
    join: "Connecting to your friend’s room…",
    public: "Looking for a public match…",
    restore: "Reconnecting to your room…",
  }[action]);
  const token = ++roomGeneration;
  try {
    const mod = await import("./online");
    const session = await mod.enter(
      action,
      prefs.players.Player1,
      prefs.size,
      code,
      message => { if (token === roomGeneration) notify(message); },
    );
    if (token !== roomGeneration) {
      session.stop();
      return;
    }
    room = session;
    if (action !== "restore") save("match", null);
    notify("");
    if (hasInvite) {
      const url = new URL(location.href);
      url.searchParams.delete("room");
      const fragment = new URLSearchParams(url.hash.slice(1));
      if (fragment.has("room")) {
        fragment.delete("room");
        url.hash = fragment.toString();
      }
      history.replaceState({ ...history.state, boxGameInvite: true }, "", url);
    }
    session.watch((v) => {
      if (room !== session) return;
      const { view: previous, match: old } = screen;
      const r = v.room;
      screen = onlineScreen(v, old);
      if (screen.kind === "waiting") {
        artOff?.();
        artOff = undefined;
        renderLobby($("#surface"), v, publicRoomURL(r.code));
        return;
      }
      if (
        dialog.open && dialog.classList.contains("result-dialog") &&
        previous?.room.status === "finished" &&
        r.status === "active"
      )
        close();
      const moved = old && Object.keys(r.state.lines).some(line => !old.state.lines[line]);
      game();
      if (dialog.open && dialog.classList.contains("result-dialog")) {
        const hint = dialog.querySelector(".rematch-hint");
        if (hint) hint.textContent = rematchHint(v);
        const again = dialog.querySelector<HTMLButtonElement>('[data-action="again"]');
        if (again) again.disabled = !canRematch(v);
      }
      if (moved)
        note(
          !!old &&
            Object.keys(r.state.boxes).length >
              Object.keys(old.state.boxes).length,
        );
      if (
        r.status === "finished" &&
        previous &&
        previous.room.status !== "finished"
      )
        result();
    });
  } catch (e) {
    notify(roomFailure(e, action));
  } finally {
    setBusy(false);
  }
}
async function leaveGame() {
  const { match } = screen;
  computer.cancel();
  roomGeneration++;
  // Another tab may have written a different local match to the shared save.
  if (match && match.mode !== "online" && JSON.stringify(read("match")) === JSON.stringify(match))
    save("match", null);
  const oldRoom = room;
  room = undefined;
  if (oldRoom) await oldRoom.leave();
  else clearRoom();
}
async function exit() {
  close();
  await leaveGame();
  setup();
  notify("");
}
function showColor(side: Side, color: Color) {
  const label = $("#selected-" + side);
  label.textContent = color;
  label.closest<HTMLElement>(".color-options")!.style.setProperty("--tone", colors[color]);
}
document.addEventListener("change", (e) => {
  const input = e.target;
  if (!(input instanceof HTMLInputElement)) return;
  if (input.name === "room-action") {
    roomAction = input.value as RoomAction;
    notify("");
    roomFields($("#room-form"), setupOptions());
  } else if (input.dataset.colorSide) {
    const side = input.dataset.colorSide as Side;
    const opponent = other(side);
    const color = input.value as Color;
    if (prefs.players[opponent].color === color) {
      const previous = prefs.players[side].color;
      prefs.players[opponent].color = previous;
      const swapped = document.querySelector<HTMLInputElement>(
        `input[name="color-${opponent}"][value="${previous}"]`,
      );
      if (swapped) {
        swapped.checked = true;
        showColor(opponent, previous);
      }
    }
    prefs.players[side].color = color;
    showColor(side, color);
    persist();
  }
});
document.addEventListener("submit", (e) => {
  if (e.target instanceof HTMLFormElement && e.target.id === "room-form") {
    e.preventDefault();
    void online(roomAction);
  }
});
document.addEventListener("invalid", (e) => {
  const input = e.target;
  if (input instanceof HTMLInputElement && input.id === "code") {
    input.setCustomValidity(roomMessages.invalidCode);
    input.setAttribute("aria-invalid", "true");
    input.setAttribute("aria-describedby", "room-help room-feedback");
    notify(roomMessages.invalidCode);
  }
}, true);
document.addEventListener("input", (e) => {
  const input = e.target as HTMLInputElement;
  if (input.dataset.player) {
    const p = prefs.players[input.dataset.player as Side];
    p.initials = initials(input.value);
    input.value = p.initials;
  }
  if (input.id === "code") {
    if (input.hasAttribute("aria-invalid")) {
      input.setCustomValidity("");
      input.removeAttribute("aria-invalid");
      input.setAttribute("aria-describedby", "room-help");
      notify("");
    }
    joinCode = input.value.toUpperCase().replace(/[^A-Z0-9]/g, "");
    input.value = joinCode;
  }
});
document.addEventListener("focusout", (e) => {
  const input = e.target as HTMLInputElement;
  if (input.dataset?.player) {
    const side = input.dataset.player as Side;
    prefs.players[side].initials ||= side === "Player1" ? "P1" : "P2";
    input.value = prefs.players[side].initials;
    persist();
  }
});
document.addEventListener("click", async (e) => {
  const b = (e.target as Element).closest<HTMLButtonElement>("button");
  if (!b || b.disabled) return;
  const { action, mode, step, edge } = b.dataset;
  const { match, view } = screen;
  unlock();
  try {
    if (mode) {
      const wasOnline = prefs.mode === "online";
      if (mode === "online" && prefs.mode !== "online") previousMode = prefs.mode;
      prefs.mode = mode as Mode;
      persist();
      if (wasOnline || mode === "online") {
        notify("");
        setup();
        $(mode === "online" ? "#online-title" : '[data-mode="online"]').focus();
      } else settings();
      return;
    }
    if (step) {
      const k = step.slice(0, -2) as keyof Size;
      prefs.size[k] = Math.min(
        10,
        Math.max(2, prefs.size[k] + Number(step.slice(-2))),
      );
      persist();
      const focused = document.activeElement === b;
      settings();
      if (focused) {
        const target = app.querySelector<HTMLButtonElement>(`[data-step="${step}"]:enabled`)
          ?? app.querySelector<HTMLButtonElement>(`[data-step^="${k}"]:enabled`);
        target?.focus({ preventScroll: true });
      }
      return;
    }
    if (edge && match) {
      focusEdge = edge;
      if (room) {
        await room.move(edge);
      } else if (
        match.mode === "local" ||
        match.state.currentPlayer === "Player1"
      ) {
        afterMove(place(match.state, edge), edge);
      }
      return;
    }
    switch (action) {
      case "apply-update":
        await applyUpdate(b);
        break;
      case "help":
        modal(
          "How to play",
          '<ol class="rules"><li><strong>Draw one line.</strong><p>Tap the space between two neighboring dots.</p></li><li><strong>Close a box.</strong><p>The fourth side claims the box for you, even if your opponent drew the other three. Take another turn.</p></li><li><strong>Claim the most boxes.</strong><p>When the board is full, the higher score wins.</p></li></ol><button class="primary" data-action="close">Got it</button>',
        );
        break;
      case "sound":
        prefs.sound = !prefs.sound;
        persist();
        soundUI();
        if (!prefs.sound) music.stop();
        else unlock();
        break;
      case "start":
        startLocal();
        break;
      case "share":
        await shareGame();
        break;
      case "share-invite":
        if (view?.room.status === "waiting") await shareGame(view.room.code);
        break;
      case "copy-link": {
        if (!view || view.room.status !== "waiting") break;
        const feedback = $("#invite-feedback");
        const url = publicRoomURL(view.room.code);
        try {
          await navigator.clipboard.writeText(url);
          feedback.textContent = "Invite link copied.";
        } catch {
          if (!feedback.isConnected) break;
          feedback.innerHTML = '<label for="manual-link">Select this invite link to copy it.</label><input id="manual-link" class="share-url" readonly value="' + esc(url) + '">';
          const field = $<HTMLInputElement>("#manual-link");
          field.focus();
          field.select();
        }
        break;
      }
      case "again":
        close();
        if (room) await room.rematch();
        else startLocal();
        break;
      case "retry-connection":
        room?.retryConnection();
        break;
      case "resume-room":
        await online("restore", b.dataset.room);
        break;
      case "exit":
        if (
          screen.kind === "waiting" ||
          (match && finished(match.state)) ||
          view?.room.status === "abandoned"
        )
          await exit();
        else
          modal(
            view ? "Leave this room?" : "Start a new game?",
            "<p>" +
              (view
                ? "Your opponent will see that you left."
                : "This will end your current match.") +
              '</p><button class="primary" data-action="confirm-exit">' +
              (view ? "Leave room" : "New game") +
              '</button><button class="plain" data-action="close">Keep playing</button>',
          );
        break;
      case "confirm-exit":
        await exit();
        break;
      case "close":
        close();
        break;
    }
  } catch (err) {
    notify(
      room ? roomFailure(err, "play") : err instanceof Error
        ? err.message
        : "Something interrupted the game. Please try again.",
    );
  }
});
async function shareGame(code?: string) {
  const url = code ? publicRoomURL(code) : publicGameURL;
  const text = code ? "Join my Box Game room with code " + code + "." : "Play Box Game with me.";
  if (await shareInvite({ title: "Box Game", text, url })) return;
  const email = "mailto:?subject=Box%20Game&body=" + encodeURIComponent(text + "\n\n" + url);
  modal(code ? "Share invite" : "Share Box Game",
    '<label for="share-url">Send this link to a friend</label><input id="share-url" class="share-url" readonly value="' +
    esc(url) + '"><a class="primary" href="' + esc(email) + '" autofocus>Share by email</a>',
  );
}
function savedMatchCode(code?: string) {
  const record = roomStore.readMatch(code) as { room?: { code?: string; status?: string } } | undefined;
  const room = record?.room;
  return room?.code && isRoomCode(room.code) && (room.status === "active" || room.status === "finished") ? room.code : undefined;
}
const afterUpdate = history.state?.setupAfterUpdate;
const saved = afterUpdate ? undefined : read<Match>("match");
if (afterUpdate) {
  const state = { ...history.state };
  delete state.setupAfterUpdate;
  history.replaceState(state, "");
}
if (
  !hasInvite &&
  !peerSave &&
  saved &&
  ["solo", "local"].includes(saved.mode) &&
  validPlayer(saved.players?.Player1) &&
  validPlayer(saved.players?.Player2) &&
  validState(saved.state)
) {
  screen = { kind: "local", match: saved };
  game();
  scheduleAI();
} else {
  if (peerSave) prefs.mode = "online";
  setup();
}
if (peerSave) void online("restore", resumeCode ?? "");

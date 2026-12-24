import { colors, type Side, type Size } from "../game";
import { esc, icon } from "../ui";
import type { Prefs, RoomAction } from "../screen";

type SetupOptions = {
  prefs: Prefs;
  previousMode: "solo" | "local";
  roomAction: RoomAction;
  joinCode: string;
  incomingCode?: string;
};

const modes = { solo: "Solo", local: "Local", online: "Online" };
const modeHelp = {
  solo: "Play the computer. Watch for chains.",
  local: "Two players share one screen and take turns.",
};
function playerInput(prefs: Prefs, side: Side) {
  const player = prefs.players[side];
  const cpu = prefs.mode === "solo" && side === "Player2";
  const title = cpu ? "Computer" : prefs.mode === "local"
    ? (side === "Player1" ? "Player 1" : "Player 2") : "Your player";
  const initialsLabel = title === "Your player" ? "Your initials" : title + " initials";
  const swatches = Object.entries(colors).map(([name, hex]) => `
    <label class="swatch" title="${name}" style="--ink:${hex}">
      <input type="radio" name="color-${side}" data-color-side="${side}" value="${name}" aria-label="${name}" ${player.color === name ? "checked" : ""}>
      <span aria-hidden="true"></span>
    </label>`).join("");
  return `<section class="player-card" aria-labelledby="title-${side}">
    <div class="player-heading">
      <h3 id="title-${side}">${title === "Your player"
        ? '<span class="long-name">Your player</span><span class="short-name">You</span>' : title}</h3>
      ${cpu ? "" : `<label class="initials-field" for="${side}">Initials
        <input id="${side}" name="${side}" data-player="${side}" aria-label="${initialsLabel}" value="${esc(player.initials)}" maxlength="6" autocomplete="off" spellcheck="false"></label>`}
    </div>
    <details class="color-options" style="--tone:${colors[player.color]}">
      <summary><i aria-hidden="true"></i><span class="sr">${title} color, </span><span id="selected-${side}">${player.color}</span></summary>
      <fieldset class="color-picker">
        <legend>Choose color</legend>
        <div class="swatches">${swatches}</div>
      </fieldset>
    </details>
  </section>`;
}
function stepper(prefs: Prefs, key: keyof Size) {
  const n = prefs.size[key];
  return (
    '<div class="step"><button type="button" data-step="' +
    key +
    '-1" aria-label="Fewer ' +
    key +
    '" ' +
    (n <= 2 ? "disabled" : "") +
    '>−</button><span aria-label="' +
    key +
    '">' +
    n +
    '</span><button type="button" data-step="' +
    key +
    '+1" aria-label="More ' +
    key +
    '" ' +
    (n >= 10 ? "disabled" : "") +
    ">+</button></div>"
  );
}
function boardSizeFields(prefs: Prefs) {
  return '<div class="field-head"><h3>Board size</h3><span>' +
    prefs.size.rows * prefs.size.columns +
    ' boxes</span></div><div class="dimensions">' +
    stepper(prefs, "columns") + "<span>×</span>" + stepper(prefs, "rows") + "</div>";
}
const roomOptions = {
  create: { label: "Host a game", help: "Create a private room and invite a friend by code, link, or QR code.", submit: "Create private room" },
  join: { label: "Join a friend", help: "Enter your friend’s six-character code to join their private room.", submit: "Join room" },
  public: { label: "Public match", help: "Find another player looking for the same board size.", submit: "Find public game" },
};
export function roomFields(form: HTMLElement, { prefs, roomAction, joinCode, incomingCode }: SetupOptions) {
  const option = roomOptions[roomAction];
  const help = roomAction === "join" && joinCode && joinCode === incomingCode
    ? "Your invite filled in the room code. Choose your player color and join."
    : option.help;
  form.innerHTML =
    '<p class="mode-help" id="room-help">' + help + '</p>' +
    (roomAction === "join"
      ? '<label class="room-code-label" for="code">Room code</label><input id="code" name="room" aria-describedby="room-help" placeholder="ABC234" maxlength="6" pattern="[A-HJ-NP-Z2-9]{6}" title="Enter the six-character room code from your friend." required autocomplete="off" autocorrect="off" autocapitalize="characters" spellcheck="false" value="' + esc(joinCode) + '">'
      : "") +
    '<div class="player-list">' +
    playerInput(prefs, "Player1") + '</div>' +
    (roomAction === "join" ? "" : boardSizeFields(prefs)) +
    '<button class="primary" type="submit">' + option.submit + '</button>';
}
export function renderSettings(root: HTMLElement, options: SetupOptions, resumeCode?: string) {
  const { prefs, previousMode, roomAction } = options;
  if (prefs.mode === "online") {
    root.innerHTML =
      '<button type="button" class="room-back plain" data-mode="' + previousMode + '">' + icon("back") + 'All modes</button>' +
      '<h1 id="online-title" tabindex="-1">Play online</h1><fieldset class="room-options"><legend>Room options</legend><div>' +
      Object.entries(roomOptions).map(([value, option]) =>
        '<label><input type="radio" name="room-action" value="' + value + '"' +
        (value === roomAction ? " checked" : "") + '><span>' + option.label + '</span></label>',
      ).join("") +
      '</div></fieldset><form id="room-form" aria-labelledby="online-title"></form>' +
      (resumeCode ? '<button class="secondary" data-action="resume-room" data-room="' + esc(resumeCode) + '">Resume room ' + esc(resumeCode) + '</button>' : "");
    roomFields(root.querySelector("#room-form")!, options);
    return;
  }
  root.innerHTML =
    '<h2>New game</h2><div class="mode-tabs" role="group" aria-label="Game mode">' +
    Object.entries(modes)
      .map(
        ([key, name]) =>
          '<button data-mode="' +
          key +
          '" aria-pressed="' +
          (prefs.mode === key) +
          '">' +
          icon(key) +
          name +
          "</button>",
      )
      .join("") +
    '</div><p class="mode-help">' +
    modeHelp[prefs.mode] +
    '</p><div class="player-list">' +
    playerInput(prefs, "Player1") +
    playerInput(prefs, "Player2") + '</div><div class="board-options">' + boardSizeFields(prefs) + "</div>" +
    '<button class="primary" data-action="start">' + icon("start") + " Start game</button>";
}

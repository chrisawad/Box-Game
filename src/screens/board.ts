import { colors, finished, grid, score } from "../game";
import type { Match } from "../screen";
import type { OnlineView } from "../online";
import { boardHtml, esc, icon } from "../ui";

const names = ["Player1", "Player2"] as const;

export function titleOf(m: Match) {
  const a = score(m.state, "Player1"),
    b = score(m.state, "Player2");
  return a === b
    ? "It’s a tie!"
    : m.players[a > b ? "Player1" : "Player2"].initials + " wins!";
}
export function canRematch(view?: OnlineView) {
  if (!view) return true;
  if (!view.connected || view.room.status !== "finished") return false;
  const votes = view.room.rematchVotes;
  return votes ? !votes[view.seat === "Player1" ? 0 : 1] : view.room.rematchRequester === view.seat;
}
export function rematchHint(view?: OnlineView) {
  if (!view || view.room.status !== "finished" || !view.connected) return "";
  const votes = view.room.rematchVotes;
  if (!votes) return canRematch(view) ? "" : "Your opponent can start the rematch.";
  const host = view.seat === "Player1";
  if (votes[host ? 0 : 1]) return "Waiting for your opponent to play again.";
  return votes[host ? 1 : 0] ? "Your opponent wants to play again." : "";
}
export function renderGame(surface: HTMLElement, m: Match, view: OnlineView | undefined, focusEdge: string) {
  const s = m.state,
    over = finished(s),
    side = s.currentPlayer,
    player = m.players[side],
    total = s.board.columns * s.board.rows;
  const opponentOffline =
    view &&
    !(view.seat === "Player1"
      ? view.room.players.player2?.connected
      : view.room.players.player1.connected);
  const locked =
    over ||
    (m.mode === "solo" && side === "Player2") ||
    !!(
      view &&
      (side !== view.seat ||
        view.syncing ||
        !view.connected ||
        opponentOffline ||
        view.room.status !== "active")
    );
  const message =
    view?.room.status === "abandoned"
      ? "Opponent left"
      : view?.retryAvailable ? "Connection paused"
      : view && !view.connected
        ? "Waiting to reconnect…"
        : over
          ? titleOf(m)
          : opponentOffline
            ? "Opponent disconnected"
            : m.mode === "solo" && side === "Player2"
              ? "Computer is thinking…"
              : player.initials + "’s turn";
  const hadFocus = document.activeElement?.hasAttribute("data-edge");
  const subtitle =
    m.mode === "solo"
      ? "Solo match"
      : m.mode === "local"
        ? "Local match"
        : "Online · " + esc(view?.room.code ?? "");
  const scores = names
    .map(
      (p) =>
        '<div class="score ' +
        (!over && p === side ? "active" : "") +
        '" style="--ink:' +
        colors[m.players[p].color] +
        '"><i></i><div><small>' +
        (m.mode === "solo" && p === "Player2"
          ? "Computer"
          : p === "Player1"
            ? "Player 1"
            : "Player 2") +
        "</small><b>" +
        esc(m.players[p].initials) +
        "</b></div><strong>" +
        score(s, p) +
        "</strong></div>",
    )
    .join("");
  let connection = "";
  if (view) {
    const abandoned = view.room.status === "abandoned";
    const connected = view.connected && !opponentOffline && !abandoned;
    const status = abandoned ? "Leave this room to start another game."
      : connected ? 'Connected<span class="sr"> to opponent</span>'
      : "Your board is saved. Play resumes when both players reconnect.";
    const route = connected && view.route !== "unknown"
      ? `<span class="connection-route">${view.route === "relay" ? "Via relay" : "Direct"}</span>` : "";
    connection = `<div class="room-connection${connected ? " connected" : ""}">
      <span class="transport">${status}</span>${route}</div>`;
    if (view.retryAvailable) connection += '<button class="plain" data-action="retry-connection">Try again</button>';
    if (view.notice) connection += `<p class="connection-note" role="status">${esc(view.notice)}</p>`;
  }
  const boardSize = `<span class="match-detail">${icon("grid")}${s.board.columns} × ${s.board.rows} board</span>`;
  const turn = `<div class="turn" role="status" style="--ink:${colors[player.color]}"><i></i>${esc(message)}</div>`;
  surface.innerHTML =
    '<div class="match-layout"><section class="match-meta panel"><div class="kicker"><span></span>' +
    subtitle +
    '</div>' + connection + '<h1>Scoreboard</h1><div class="scores">' +
    scores +
    '</div>' +
    (view ? `<div class="room-actions">${turn}<button class="plain leave-room" data-action="exit">${icon("exit")}Leave room</button></div>` : turn + boardSize) +
    (over && rematchHint(view) ? '<p class="rematch-hint" role="status">' + rematchHint(view) + '</p>' : "") +
    (over && canRematch(view)
      ? '<button class="primary" data-action="again">Play again</button>'
      : "") +
    (view ? "" : '<button class="secondary" data-action="exit">New game</button>') +
    '</section><section class="play-area"><div class="board-space">' +
    boardHtml(s, m.players, locked, m.last) +
    '</div><div class="progress-row">' + (view ? boardSize : "") + '<span>' +
    Object.keys(s.lines).length +
    " / " +
    grid(s.board).edges.length +
    " lines</span><span>" +
    (total - Object.keys(s.boxes).length) +
    " boxes left</span></div></section></div>";
  if (hadFocus) {
    const b =
      surface.querySelector<HTMLButtonElement>('[data-edge="' + focusEdge + '"]:not(:disabled)') ??
      surface.querySelector<HTMLButtonElement>(".edge:not(:disabled)");
    b?.focus({ preventScroll: true });
  }
}

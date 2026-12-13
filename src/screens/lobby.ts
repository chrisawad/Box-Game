import type { OnlineView } from "../online";
import { drawInviteQR } from "@chrisawad/multiplayer/invite";
import { esc, icon } from "../ui";

export function renderLobby(surface: HTMLElement, view: OnlineView, inviteURL: string) {
  const r = view.room;
  const waiting = r.status === "waiting";
  const status = !waiting ? "This room has closed."
    : r.public ? "Looking for a player for this board size…" : "Waiting for a friend to join…";
  const invite = waiting ? `
    <p class="room-code-label">Room code</p><strong class="room-code">${esc(r.code)}</strong>
    <canvas class="invite-qr" width="384" height="384" role="img" aria-label="QR code for room ${esc(r.code)}" hidden></canvas>
    <div class="invite-actions">
      <button class="plain" data-action="copy-link">${icon("link")}Copy link</button>
      <button class="plain" data-action="share-invite">${icon("share")}Share invite</button>
    </div>
    <p id="invite-feedback" role="status"></p>` : "";
  surface.innerHTML = `<section class="room-lobby" aria-labelledby="lobby-title">
    <button class="plain leave-room" data-action="exit">${icon("exit")}Leave room</button>
    <h1 id="lobby-title">Online room</h1>
    <div class="waiting panel">
      <div class="waiting-mark">${icon("online")}</div>
      <p role="status">${status}</p>
      ${view.notice ? '<p class="connection-note" role="status">' + esc(view.notice) + '</p>' : ""}
      ${invite}
    </div>
  </section>`;
  if (waiting) void showInviteQR(surface.querySelector<HTMLCanvasElement>(".invite-qr")!, inviteURL);
}
async function showInviteQR(canvas: HTMLCanvasElement, url: string) {
  try {
    await drawInviteQR(canvas, url, 384, 4);
    canvas.hidden = false;
  } catch {
    if (canvas.isConnected) document.querySelector<HTMLElement>("#invite-feedback")!.textContent = "The QR code couldn’t load. Use Copy link or Share invite.";
  }
}

import type { Mode, Pair, Size, State } from "./game";
import type { OnlineView } from "./online";
import type { RoomOperation } from "./room-feedback";

export type Prefs = { mode: Mode; size: Size; players: Pair; sound: boolean };
export type Match = { mode: Mode; players: Pair; state: State; last?: string };
export type RoomAction = Exclude<RoomOperation, "restore" | "play">;

export type Screen =
  | { kind: "setup"; match?: never; view?: never }
  | { kind: "waiting"; match?: never; view: OnlineView }
  | { kind: "local"; match: Match; view?: never }
  | { kind: "online"; match: Match; view: OnlineView };

export function onlineScreen(view: OnlineView, prior?: Match): Screen {
  const { players, state } = view.room;
  if (!players.player2) return { kind: "waiting", view };
  const lines = Object.keys(state.lines);
  const last = lines.filter(line => !prior?.state.lines[line]).at(-1) ?? (lines.length ? prior?.last : undefined);
  return {
    kind: "online", view,
    match: {
      mode: "online", last, state,
      players: { Player1: players.player1, Player2: players.player2 },
    },
  };
}

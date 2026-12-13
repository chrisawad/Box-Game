import { validPlayer, validSize, type Player, type Size } from "./game";
import { createRoomCodes } from "@chrisawad/multiplayer/invite";
import { createRoomPersistence } from "@chrisawad/multiplayer/persistence";

export const codes = createRoomCodes(6);
export const roomStorageKey = "box-game.peer-room.v1";
export const roomStore = createRoomPersistence<Player, Size>({
  namespace: "chrisawad-box-v1", codes, roomKey: roomStorageKey, lobbyKey: "box-game.waiting-host.v1",
  isProfile: validPlayer,
  isSettings: validSize,
});
export const { waitingHost, clear: clearRoom } = roomStore;

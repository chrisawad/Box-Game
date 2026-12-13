import { createRoomFeedback } from "@chrisawad/multiplayer/feedback";
export { RoomError, type RoomOperation } from "@chrisawad/multiplayer/feedback";
export const { roomMessages, roomFailure } = createRoomFeedback(6);

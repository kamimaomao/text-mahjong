import { addPlayer, createRoom, setReady, startRound } from "./reducer";

export function createDemoRoom() {
  let room = createRoom("demo", "host");
  room = addPlayer(room, { id: "guest", name: "Guest" });
  room = setReady(room, "host", true);
  room = setReady(room, "guest", true);
  return startRound(room, 20260622);
}

import type { GameAction, RoomState } from "@text-mahjong/core";

export type SessionRole = "local" | "host" | "guest";

export type SessionMessage =
  | {
      type: "hello";
      name: string;
    }
  | {
      type: "welcome";
      playerId: string;
      room: RoomState;
      note: string;
    }
  | {
      type: "actionRequest";
      action: GameAction;
    }
  | {
      type: "snapshot";
      room: RoomState;
      note: string;
    }
  | {
      type: "error";
      message: string;
    };

export function createActionRequest(action: GameAction): SessionMessage {
  return { type: "actionRequest", action };
}

export function createHello(name: string): SessionMessage {
  return { type: "hello", name };
}

export function createWelcome(playerId: string, room: RoomState, note: string): SessionMessage {
  return { type: "welcome", playerId, room, note };
}

export function createSnapshot(room: RoomState, note: string): SessionMessage {
  return { type: "snapshot", room, note };
}

export function createError(message: string): SessionMessage {
  return { type: "error", message };
}

export function parseSessionMessage(message: unknown): SessionMessage | null {
  if (!message || typeof message !== "object") return null;
  const candidate = message as Partial<SessionMessage>;
  if (candidate.type === "hello" && "name" in candidate) {
    return candidate as SessionMessage;
  }
  if (
    candidate.type === "welcome" &&
    "playerId" in candidate &&
    "room" in candidate &&
    "note" in candidate
  ) {
    return candidate as SessionMessage;
  }
  if (candidate.type === "actionRequest" && "action" in candidate) {
    return candidate as SessionMessage;
  }
  if (candidate.type === "snapshot" && "room" in candidate) {
    return candidate as SessionMessage;
  }
  if (candidate.type === "error" && "message" in candidate) {
    return candidate as SessionMessage;
  }
  return null;
}

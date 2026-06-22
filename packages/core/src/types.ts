export type TileKind = "text" | "wildcard";

export interface Tile {
  id: string;
  text: string;
  kind: TileKind;
}

export interface Player {
  id: string;
  name: string;
  ready: boolean;
  hand: Tile[];
  score: number;
}

export type RoomPhase = "lobby" | "playing" | "finished";

export interface Discard {
  playerId: string;
  tile: Tile;
}

export type RoundResult =
  | { kind: "win"; winnerId: string; phrase: string }
  | { kind: "draw" };

export interface RoomState {
  id: string;
  hostId: string;
  phase: RoomPhase;
  players: Player[];
  deck: Tile[];
  discards: Discard[];
  currentPlayerId: string | null;
  hasDrawn: boolean;
  seq: number;
  stateVersion: number;
  result: RoundResult | null;
  log: string[];
}

export type PlayerInput = {
  id: string;
  name: string;
};

export type GameAction =
  | { type: "draw"; playerId: string }
  | { type: "discard"; playerId: string; tileId: string }
  | {
      type: "submitWin";
      playerId: string;
      phrase: string;
      tileIds: string[];
      accepted: boolean;
    };

export type PhraseValidation =
  | { ok: true; wildcardUsed: number }
  | { ok: false; reason: string };

import { createDeck, shuffleDeck } from "./deck";
import type {
  GameAction,
  PhraseValidation,
  Player,
  PlayerInput,
  RoomState,
  Tile
} from "./types";

const HAND_SIZE = 7;

export function createRoom(roomId: string, hostId: string): RoomState {
  return {
    id: roomId,
    hostId,
    phase: "lobby",
    players: [{ id: hostId, name: "Host", ready: false, hand: [], score: 0 }],
    deck: [],
    discards: [],
    currentPlayerId: null,
    hasDrawn: false,
    seq: 0,
    stateVersion: 0,
    result: null,
    log: ["房间已创建"]
  };
}

export function addPlayer(room: RoomState, player: PlayerInput): RoomState {
  if (room.phase !== "lobby") throw new Error("room already started");
  if (room.players.some((existing) => existing.id === player.id)) return room;
  if (room.players.length >= 4) throw new Error("room is full");

  return bump({
    ...room,
    players: [...room.players, { ...player, ready: false, hand: [], score: 0 }],
    log: [...room.log, `${player.name} 加入房间`]
  });
}

export function setReady(room: RoomState, playerId: string, ready: boolean): RoomState {
  return bump({
    ...room,
    players: room.players.map((player) =>
      player.id === playerId ? { ...player, ready } : player
    ),
    log: [...room.log, `${findPlayer(room, playerId).name}${ready ? "已准备" : "取消准备"}`]
  });
}

export function startRound(
  room: RoomState,
  seed: number,
  options: { deckSize?: number } = {}
): RoomState {
  if (room.players.length < 2) throw new Error("need at least two players");
  if (!room.players.every((player) => player.ready)) throw new Error("all players must be ready");

  const sourceDeck = shuffleDeck(createDeck(), seed).slice(0, options.deckSize);
  const players: Player[] = room.players.map((player, playerIndex) => ({
    ...player,
    hand: sourceDeck.slice(playerIndex * HAND_SIZE, (playerIndex + 1) * HAND_SIZE)
  }));
  const deck = sourceDeck.slice(players.length * HAND_SIZE);

  return bump({
    ...room,
    phase: "playing",
    players,
    deck,
    discards: [],
    currentPlayerId: players[0]?.id ?? null,
    hasDrawn: false,
    result: null,
    log: [...room.log, "牌局开始"]
  });
}

export function applyAction(room: RoomState, action: GameAction): RoomState {
  if (room.phase !== "playing") throw new Error("round is not playing");
  assertCurrentPlayer(room, action.playerId);

  if (action.type === "draw") return draw(room, action.playerId);
  if (action.type === "discard") return discard(room, action.playerId, action.tileId);
  return submitWin(room, action.playerId, action.phrase, action.accepted);
}

export function validatePhrase(tiles: Tile[], phrase: string): PhraseValidation {
  const counts = new Map<string, number>();
  let wildcards = 0;

  for (const tile of tiles) {
    if (tile.kind === "wildcard") {
      wildcards += 1;
    } else {
      counts.set(tile.text, (counts.get(tile.text) ?? 0) + 1);
    }
  }

  let wildcardUsed = 0;
  for (const char of [...phrase]) {
    const count = counts.get(char) ?? 0;
    if (count > 0) {
      counts.set(char, count - 1);
      continue;
    }
    if (wildcards > 0) {
      wildcards -= 1;
      wildcardUsed += 1;
      continue;
    }
    return { ok: false, reason: `missing character ${char}` };
  }

  return { ok: true, wildcardUsed };
}

function draw(room: RoomState, playerId: string): RoomState {
  if (room.hasDrawn) throw new Error("player has already drawn");
  const [tile, ...deck] = room.deck;
  if (!tile) return finishDraw(room);

  return bump({
    ...room,
    deck,
    hasDrawn: true,
    players: room.players.map((player) =>
      player.id === playerId ? { ...player, hand: [...player.hand, tile] } : player
    ),
    log: [...room.log, `${findPlayer(room, playerId).name} 摸牌`]
  });
}

function discard(room: RoomState, playerId: string, tileId: string): RoomState {
  if (!room.hasDrawn) throw new Error("draw before discard");
  const player = findPlayer(room, playerId);
  const tile = player.hand.find((candidate) => candidate.id === tileId);
  if (!tile) throw new Error("tile is not in hand");

  const nextRoom = bump({
    ...room,
    players: room.players.map((candidate) =>
      candidate.id === playerId
        ? { ...candidate, hand: candidate.hand.filter((handTile) => handTile.id !== tileId) }
        : candidate
    ),
    discards: [...room.discards, { playerId, tile }],
    currentPlayerId: nextPlayerId(room, playerId),
    hasDrawn: false,
    log: [...room.log, `${player.name} 打出「${tile.text}」`]
  });

  return nextRoom.deck.length === 0 ? finishDraw(nextRoom) : nextRoom;
}

function submitWin(
  room: RoomState,
  playerId: string,
  phrase: string,
  accepted: boolean
): RoomState {
  if (!accepted) {
    return bump({
      ...room,
      log: [...room.log, `${findPlayer(room, playerId).name} 的「${phrase}」未通过`]
    });
  }

  return bump({
    ...room,
    phase: "finished",
    result: { kind: "win", winnerId: playerId, phrase },
    players: room.players.map((player) => ({
      ...player,
      score: player.score + (player.id === playerId ? 1 : -1)
    })),
    log: [...room.log, `${findPlayer(room, playerId).name} 胡牌：${phrase}`]
  });
}

function finishDraw(room: RoomState): RoomState {
  return bump({
    ...room,
    phase: "finished",
    result: { kind: "draw" },
    log: [...room.log, "牌墙耗尽，流局"]
  });
}

function assertCurrentPlayer(room: RoomState, playerId: string): void {
  if (room.currentPlayerId !== playerId) throw new Error("not this player's turn");
}

function findPlayer(room: RoomState, playerId: string): Player {
  const player = room.players.find((candidate) => candidate.id === playerId);
  if (!player) throw new Error("player not found");
  return player;
}

function nextPlayerId(room: RoomState, playerId: string): string {
  const index = room.players.findIndex((player) => player.id === playerId);
  return room.players[(index + 1) % room.players.length]?.id ?? playerId;
}

function bump(room: RoomState): RoomState {
  return {
    ...room,
    seq: room.seq + 1,
    stateVersion: room.stateVersion + 1
  };
}

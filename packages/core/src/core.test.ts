import { describe, expect, it } from "vitest";
import {
  addPlayer,
  applyAction,
  createDeck,
  createRoom,
  setReady,
  shuffleDeck,
  startRound,
  validatePhrase
} from "./index";

describe("text mahjong core", () => {
  it("creates a deck with text tiles and wildcard flowers", () => {
    const deck = createDeck();

    expect(deck).toHaveLength(144);
    expect(deck.filter((tile) => tile.kind === "wildcard")).toHaveLength(4);
    expect(deck.some((tile) => tile.text === "我")).toBe(true);
  });

  it("weights meme-ready text tiles instead of using a flat distribution", () => {
    const deck = createDeck();

    expect(countText(deck, "我")).toBe(6);
    expect(countText(deck, "班")).toBe(6);
    expect(countText(deck, "钱")).toBe(4);
    expect(countText(deck, "啊")).toBe(4);
    expect(countText(deck, "摆")).toBe(2);
    expect(countText(deck, "躺")).toBe(2);
    expect(countText(deck, "谱")).toBe(2);
    expect(deck.filter((tile) => tile.kind === "text")).toHaveLength(140);
  });

  it("shuffles deterministically with the same seed", () => {
    const deck = createDeck();

    expect(shuffleDeck(deck, 42).map((tile) => tile.id).slice(0, 8)).toEqual(
      shuffleDeck(deck, 42).map((tile) => tile.id).slice(0, 8)
    );
    expect(shuffleDeck(deck, 42).map((tile) => tile.id).slice(0, 8)).not.toEqual(
      shuffleDeck(deck, 43).map((tile) => tile.id).slice(0, 8)
    );
  });

  it("starts a round after two players are ready", () => {
    let room = createRoom("room-1", "host");
    room = addPlayer(room, { id: "guest", name: "Guest" });
    room = setReady(room, "host", true);
    room = setReady(room, "guest", true);

    room = startRound(room, 7);

    expect(room.phase).toBe("playing");
    expect(room.players).toHaveLength(2);
    expect(room.players[0]?.hand).toHaveLength(7);
    expect(room.players[1]?.hand).toHaveLength(7);
    expect(room.currentPlayerId).toBe("host");
  });

  it("lets only the current player draw and discard", () => {
    let room = createStartedRoom();

    expect(() => applyAction(room, { type: "draw", playerId: "guest" })).toThrow(
      "not this player's turn"
    );

    room = applyAction(room, { type: "draw", playerId: "host" });
    expect(room.players[0]?.hand).toHaveLength(8);

    const discardedTileId = room.players[0]?.hand[0]?.id;
    if (!discardedTileId) throw new Error("missing tile");

    room = applyAction(room, {
      type: "discard",
      playerId: "host",
      tileId: discardedTileId
    });

    expect(room.players[0]?.hand).toHaveLength(7);
    expect(room.discards[0]?.tile.id).toBe(discardedTileId);
    expect(room.currentPlayerId).toBe("guest");
  });

  it("validates submitted phrases with wildcard flowers", () => {
    const tiles = [
      { id: "wo", text: "我", kind: "text" as const },
      { id: "ai", text: "爱", kind: "text" as const },
      { id: "wild", text: "花", kind: "wildcard" as const }
    ];

    expect(validatePhrase(tiles, "我爱你").ok).toBe(true);
    expect(validatePhrase(tiles, "我爱天地").ok).toBe(false);
  });

  it("ends the round when the host accepts a win", () => {
    let room = createStartedRoom();
    room = applyAction(room, { type: "draw", playerId: "host" });
    const phraseTileIds = room.players[0]?.hand.slice(0, 2).map((tile) => tile.id) ?? [];

    room = applyAction(room, {
      type: "submitWin",
      playerId: "host",
      phrase: "我爱",
      tileIds: phraseTileIds,
      accepted: true
    });

    expect(room.phase).toBe("finished");
    expect(room.result?.kind).toBe("win");
    if (room.result?.kind !== "win") throw new Error("expected win result");
    expect(room.result.winnerId).toBe("host");
  });

  it("ends in a draw when the deck is exhausted after discard", () => {
    let room = createStartedRoom({ deckSize: 16 });

    room = applyAction(room, { type: "draw", playerId: "host" });
    const hostTile = room.players[0]?.hand[0]?.id;
    if (!hostTile) throw new Error("missing host tile");
    room = applyAction(room, { type: "discard", playerId: "host", tileId: hostTile });

    room = applyAction(room, { type: "draw", playerId: "guest" });
    const guestTile = room.players[1]?.hand[0]?.id;
    if (!guestTile) throw new Error("missing guest tile");
    room = applyAction(room, { type: "discard", playerId: "guest", tileId: guestTile });

    expect(room.phase).toBe("finished");
    expect(room.result?.kind).toBe("draw");
  });
});

function createStartedRoom(options: { deckSize?: number } = {}) {
  let room = createRoom("room-1", "host");
  room = addPlayer(room, { id: "guest", name: "Guest" });
  room = setReady(room, "host", true);
  room = setReady(room, "guest", true);
  return startRound(room, 3, options);
}

function countText(deck: ReturnType<typeof createDeck>, text: string) {
  return deck.filter((tile) => tile.kind === "text" && tile.text === text).length;
}

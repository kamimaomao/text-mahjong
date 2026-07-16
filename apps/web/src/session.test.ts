import { describe, expect, it } from "vitest";
import { createRoom } from "@text-mahjong/core";
import { createHello, createWelcome, parseSessionMessage } from "./session";

describe("peer session messages", () => {
  it("parses a guest hello", () => {
    expect(parseSessionMessage(createHello("玩家2"))).toEqual({ type: "hello", name: "玩家2" });
  });

  it("assigns a stable player id in the welcome message", () => {
    const room = createRoom("8848", "host");
    const welcome = createWelcome("guest-2", room, "入座成功");

    expect(parseSessionMessage(welcome)).toMatchObject({
      type: "welcome",
      playerId: "guest-2",
      note: "入座成功"
    });
  });
});

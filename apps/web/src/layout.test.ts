import { describe, expect, it } from "vitest";
import { getSeatLayouts, moveItemById } from "./layout";

describe("table layout helpers", () => {
  it("places two players across the table", () => {
    expect(getSeatLayouts(["host", "guest"]).map((seat) => seat.position)).toEqual([
      "bottom",
      "top"
    ]);
  });

  it("places three players around bottom, left, and right", () => {
    expect(getSeatLayouts(["host", "guest-2", "guest-3"]).map((seat) => seat.position)).toEqual([
      "bottom",
      "left",
      "right"
    ]);
  });

  it("places four players on all four sides", () => {
    expect(
      getSeatLayouts(["host", "guest-2", "guest-3", "guest-4"]).map((seat) => seat.position)
    ).toEqual(["bottom", "left", "top", "right"]);
  });

  it("moves a hand tile before the dropped tile", () => {
    const tiles = [
      { id: "a", text: "一" },
      { id: "b", text: "二" },
      { id: "c", text: "三" },
      { id: "d", text: "四" }
    ];

    expect(moveItemById(tiles, "d", "b").map((tile) => tile.id)).toEqual(["a", "d", "b", "c"]);
  });
});

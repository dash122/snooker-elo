import assert from "node:assert/strict";
import test from "node:test";
import { boardColours } from "../lib/board-colours.ts";

const palette = ["green", "forest", "teal", "ocean", "indigo", "violet", "wine", "brick"];
const colours = (a, b) => boardColours(a, b, palette, "green");

test("a member's chosen colour is kept", () => {
  assert.deepEqual(colours({ id: "p1", colour: "ocean" }, { id: "p2", colour: "wine" }), ["ocean", "wine"]);
  assert.deepEqual(colours({ id: "p1", colour: "ocean" }, { id: "p2", colour: "ocean" }), ["ocean", "ocean"]);
});

test("members on the default colour never share a board colour", () => {
  for (let i = 0; i < 40; i++) for (let j = 0; j < 40; j++) {
    if (i === j) continue;
    const [a, b] = colours({ id: `p${i}`, colour: "green" }, { id: `p${j}` });
    assert.notEqual(a, b);
    assert.ok(palette.includes(a) && palette.includes(b) && a !== "green" && b !== "green");
  }
});

test("a default side moves out of the way of a chosen colour", () => {
  for (const colour of palette.slice(1)) for (let i = 0; i < 20; i++) {
    const [a, b] = colours({ id: `p${i}` }, { id: "x", colour });
    assert.equal(b, colour);
    assert.notEqual(a, colour);
  }
});

test("an unknown stored colour falls back instead of breaking the board", () => {
  const [a] = colours({ id: "p1", colour: "not-a-colour" }, { id: "p2" });
  assert.ok(palette.includes(a));
});

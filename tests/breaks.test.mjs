import test from "node:test";
import assert from "node:assert/strict";
import { groupBreaks } from "../lib/breaks.ts";

test("breaks are grouped in side order and listed highest first", () => {
  const recorded = [{ playerId: "b", value: 22 }, { playerId: "a", value: 27 }, { playerId: "a", value: 50 }, { playerId: "b", value: 34 }, { playerId: "a", value: 24 }, { playerId: "a", value: 0 }];
  assert.deepEqual(groupBreaks(recorded, ["a", "b"]), [{ playerId: "a", values: [50, 27, 24] }, { playerId: "b", values: [34, 22] }]);
  assert.equal(recorded[0].value, 22, "the stored order is left alone");
  assert.deepEqual(groupBreaks(undefined), []);
});

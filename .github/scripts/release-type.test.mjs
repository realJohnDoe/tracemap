import assert from "node:assert/strict";
import { test } from "node:test";
import { checkRelease } from "./release-type.mjs";

const revert = 'Revert "feat: y"\n\nThis reverts commit 0433ac6.';

void test("passes when the commits release what the title says", () => {
  for (const [title, ...messages] of [
    ["build: x", "build: x"],
    ["build: x", "build(deps): x", "Merge branch 'main' into x"],
    ["feat(cli): x", "fix: a", "feat: b", "docs: c"],
    ["feat!: x", "feat!: x\n\nBREAKING CHANGE: y"],
    ["feat!: x", "fix: x\n\nBREAKING CHANGE: y"],
    ["revert: y", revert],
    ["fix: x", "perf: x"],
  ])
    assert.deepEqual(checkRelease(title, messages), [], `${title}: ${messages.join()}`);
});

void test("fails otherwise", () => {
  for (const [title, ...messages] of [
    ["build: x", "fix: x"],
    ["build: x", "build: x", "Point at the new name"],
    ["feat: x", "docs: x"],
    ["build: x", "build: x\n\nBREAKING CHANGE: y"],
    ["feat!: x", "feat!: x"],
    ["build: x", revert],
  ])
    assert.equal(checkRelease(title, messages).length, 1, `${title}: ${messages.join()}`);
});

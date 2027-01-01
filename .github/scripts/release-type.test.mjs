import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { test } from "node:test";
import { checkRelease } from "./release-type.mjs";

const revert = 'Revert "feat: y"\n\nThis reverts commit 0433ac6.';
const shipped = ["packages/cli/README.md"];

void test("passes when the commits release what the title says", () => {
  for (const [title, ...messages] of [
    ["build: x", "build: x"],
    ["build: x", "build(deps): x", "Merge branch 'main' into x"],
    ["feat(cli): x", "fix: a", "feat: b", "docs: c"],
    ["feat!: x", "feat!: x\n\nBREAKING CHANGE: y"],
    ["feat!: x", "fix: x\n\nBREAKING CHANGE: y"],
    ["revert: y", revert],
    ["fix: x", "perf: x"],
    ["fix: x", "fix: x", "feat(web): y"],
  ])
    assert.deepEqual(checkRelease(title, messages, shipped), [], `${title}: ${messages.join()}`);
});

void test("fails otherwise", () => {
  for (const [title, ...messages] of [
    ["build: x", "fix: x"],
    ["build: x", "build: x", "Point at the new name"],
    ["feat: x", "docs: x"],
    ["build: x", "build: x\n\nBREAKING CHANGE: y"],
    ["feat!: x", "feat!: x"],
    ["build: x", revert],
    ["feat: x", "feat(web): x"],
  ])
    assert.equal(checkRelease(title, messages, shipped).length, 1, `${title}: ${messages.join()}`);
});

void test("fails a release that ships nothing new", () => {
  const files = ["apps/web/src/App.tsx", "packages/core/test/render.test.ts"];
  for (const title of ["feat: x", "fix: x", "perf: x", "feat(cli): x"])
    assert.equal(checkRelease(title, [title], files).length, 1, title);
  assert.equal(checkRelease("feat!: x", ["feat!: x\n\nBREAKING CHANGE: y"], files).length, 1);
  assert.equal(checkRelease("revert: y", [revert], files).length, 1);
  for (const title of ["feat(web): x", "fix(skills): x", "docs: x"])
    assert.deepEqual(checkRelease(title, [title], files), [], title);
});

void test("fails an unreleased source change without a stated reason", () => {
  for (const file of ["packages/cli/src/main.ts", "packages/core/src/spec.ts"]) {
    for (const title of ["refactor: x", "feat(web): x"]) {
      assert.equal(checkRelease(title, [title], [file], "No release:\nwhy").length, 1, title);
      assert.deepEqual(checkRelease(title, [title], [file], "a\r\nNo release: dead code"), []);
    }
  }
});

// The checker above has to agree with what semantic-release does under .releaserc.json.
void test("semantic-release releases nothing for the web and skills scopes", async () => {
  const require = createRequire(import.meta.resolve("semantic-release"));
  const { analyzeCommits } = await import(require.resolve("@semantic-release/commit-analyzer"));
  const { plugins } = JSON.parse(readFileSync(new URL("../../.releaserc.json", import.meta.url)));
  const [, config] = plugins.find(([name]) => name === "@semantic-release/commit-analyzer");
  const footer = "\n\nBREAKING CHANGE: y";
  for (const [message, release] of [
    ["feat(web): x", null],
    ["fix(skills): x", null],
    [`feat(web): x${footer}`, null],
    [`feat(web)!: x${footer}`, "major"],
    ["feat: x", "minor"],
    ["fix(cli): x", "patch"],
    ["perf: x", "patch"],
    [`fix: x${footer}`, "major"],
    [revert, "patch"],
    ["refactor: x", null],
  ]) {
    const context = { cwd: process.cwd(), commits: [{ message }], logger: { log() {} } };
    assert.equal(await analyzeCommits(config, context), release, message);
  }
});

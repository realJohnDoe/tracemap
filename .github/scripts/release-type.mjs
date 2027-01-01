// PRs land as merge commits, so semantic-release reads each commit message, not the PR title. This
// checks that every commit is a Conventional Commit and that together they release what the title says.
// Usage: PR_TITLE=… node release-type.mjs, with one JSON-encoded commit message per stdin line.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const HEADER = /^(feat|fix|docs|chore|test|ci|refactor|perf|build|style|revert)(\(.*\))?(!)?: \S/;
// As semantic-release's default (angular) preset reads them, which ignores `!` and `BREAKING-CHANGE`.
const BREAKING = /^[\s|*]*BREAKING CHANGE[:\s]/im;
const REVERT = /^(?:Revert|revert:)\s[\s\S]+?This reverts commit \w{7,40}\b/i;
const LEVELS = ["none", "patch", "minor", "major"];
const TYPE_LEVELS = { feat: 2, fix: 1, perf: 1 };

export function checkRelease(title, messages) {
  const errors = [];
  let level = 0;
  for (const message of messages) {
    const subject = message.split("\n", 1)[0];
    if (subject.startsWith("Merge ")) continue;
    const [, type, , bang] = HEADER.exec(subject) ?? [];
    if (!type && !subject.startsWith('Revert "'))
      errors.push(`Not a Conventional Commit: "${subject}"`);
    const breaking = BREAKING.test(message);
    if (bang && !breaking)
      errors.push(`"!" alone releases nothing, add a "BREAKING CHANGE:" footer: "${subject}"`);
    // A `!` header is not parsed by semantic-release, so its type does not count.
    const own = bang ? 0 : (TYPE_LEVELS[type] ?? 0);
    level = Math.max(level, breaking ? 3 : REVERT.test(message) ? 1 : own);
  }

  const [, type, , bang] = HEADER.exec(title) ?? [];
  const titleLevel = bang ? 3 : type === "revert" ? 1 : (TYPE_LEVELS[type] ?? 0);
  // A bad commit already explains a level mismatch.
  if (!errors.length && level !== titleLevel)
    errors.push(
      `The title "${title}" means release level "${LEVELS[titleLevel]}", but the commits mean "${LEVELS[level]}". Change the title or the commit messages.`,
    );
  return errors;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const messages = readFileSync(0, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  const errors = checkRelease(process.env.PR_TITLE, messages);
  if (errors.length) {
    console.error(errors.join("\n"));
    console.error(
      "\nTo reword commits: `git commit --amend` for the last one, or `git rebase -i origin/main` " +
        "(mark them `reword`), then `git push --force-with-lease`.",
    );
    process.exit(1);
  }
}

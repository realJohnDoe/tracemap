// PRs land as merge commits, so semantic-release reads each commit message, not the PR title. This
// checks that every commit is a Conventional Commit, that together they release what the title says,
// and that a release happens exactly when what the npm package ships has changed.
// Usage: PR_TITLE=… PR_BODY=… node release-type.mjs <file listing changed paths>, with one
// JSON-encoded commit message per stdin line.
import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

const HEADER = /^(feat|fix|docs|chore|test|ci|refactor|perf|build|style|revert)(\(.*\))?(!)?: \S/;
// .releaserc.json releases nothing for these scopes. A `!` header has no parsed scope.
const UNPUBLISHED = ["(web)", "(skills)"];
// Source is bundled into the CLI; the rest of what ships is how it is built and presented.
const SOURCE = /^packages\/(cli|core)\/src\//;
const SHIPPED = /^packages\/cli\/(package\.json|README\.md|scripts\/build\.mjs)$/;
const TEST = /\.test\.\w+$/;
const NO_RELEASE = /^No release:[ \t]*\S/im;
// As semantic-release's default (angular) preset reads them, which ignores `!` and `BREAKING-CHANGE`.
const BREAKING = /^[\s|*]*BREAKING CHANGE[:\s]/im;
const REVERT = /^(?:Revert|revert:)\s[\s\S]+?This reverts commit \w{7,40}\b/i;
const LEVELS = ["none", "patch", "minor", "major"];
const TYPE_LEVELS = { feat: 2, fix: 1, perf: 1 };

export function checkRelease(title, messages, files, body = "") {
  const errors = [];
  let level = 0;
  for (const message of messages) {
    const subject = message.split("\n", 1)[0];
    if (subject.startsWith("Merge ")) continue;
    const [, type, scope, bang] = HEADER.exec(subject) ?? [];
    if (!type && !subject.startsWith('Revert "'))
      errors.push(`Not a Conventional Commit: "${subject}"`);
    const breaking = BREAKING.test(message);
    if (bang && !breaking)
      errors.push(`"!" alone releases nothing, add a "BREAKING CHANGE:" footer: "${subject}"`);
    // A `!` header is not parsed by semantic-release, so its type does not count.
    const own = bang ? 0 : (TYPE_LEVELS[type] ?? 0);
    const released = breaking ? 3 : REVERT.test(message) ? 1 : own;
    level = Math.max(level, !bang && UNPUBLISHED.includes(scope) ? 0 : released);
  }

  const [, type, scope, bang] = HEADER.exec(title) ?? [];
  const typeLevel = type === "revert" ? 1 : (TYPE_LEVELS[type] ?? 0);
  const titleLevel = bang ? 3 : UNPUBLISHED.includes(scope) ? 0 : typeLevel;
  // A bad commit already explains a level mismatch.
  if (!errors.length && level !== titleLevel)
    errors.push(
      `The title "${title}" means release level "${LEVELS[titleLevel]}", but the commits mean "${LEVELS[level]}". Change the title or the commit messages.`,
    );

  const source = files.filter((file) => SOURCE.test(file) && !TEST.test(file));
  if (titleLevel && !source.length && !files.some((file) => SHIPPED.test(file)))
    errors.push(
      `The title "${title}" releases the CLI, but nothing it ships changed. Use a type that releases nothing, or the scope (web) or (skills).`,
    );
  if (!titleLevel && source.length && !NO_RELEASE.test(body))
    errors.push(
      `The title "${title}" releases nothing, but ${source[0]} ships in the CLI. Use "fix:" or "feat:" if a CLI user can notice the change, else add a line "No release: <reason>" to the PR description.`,
    );
  return errors;
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const messages = readFileSync(0, "utf8")
    .split("\n")
    .filter(Boolean)
    .map((line) => JSON.parse(line));
  const files = readFileSync(process.argv[2], "utf8").split("\n").filter(Boolean);
  const errors = checkRelease(process.env.PR_TITLE, messages, files, process.env.PR_BODY);
  if (errors.length) {
    console.error(errors.join("\n"));
    console.error(
      "\nEditing the title or description re-runs this check. To reword commits: `git commit --amend` for the last one, or `git rebase -i origin/main` " +
        "(mark them `reword`), then `git push --force-with-lease`.",
    );
    process.exit(1);
  }
}

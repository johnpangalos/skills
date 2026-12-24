// S1, S2: the setup skill names exactly the templates it ships, and the settings template
// protects what judges a change and runs the Stop hook from the project folder.
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

const SETUP = new URL("../skills/setup/", import.meta.url).pathname;
const TEMPLATES = join(SETUP, "templates");

function files(dir: string, prefix = ""): string[] {
  return readdirSync(dir).flatMap(n => (statSync(join(dir, n)).isDirectory() ? files(join(dir, n), `${prefix}${n}/`) : [`${prefix}${n}`]));
}

test("S1 SKILL.md names every template, and every template it names exists", () => {
  const skill = readFileSync(join(SETUP, "SKILL.md"), "utf8");
  const named = new Set([...skill.matchAll(/^\| `([^`]+)` \|/gm)].map(m => m[1]));
  assert.deepEqual([...named].sort(), files(TEMPLATES).sort());
});

test("S1 shell templates are executable", () => {
  for (const f of files(TEMPLATES).filter(f => f.endsWith(".sh"))) {
    assert.ok(statSync(join(TEMPLATES, f)).mode & 0o100, `${f} is executable`);
  }
});

test("S2 settings deny Edit on the protected paths (Edit rules cover every file-editing tool; Write rules never match), and run the hook from the project", () => {
  const s = JSON.parse(readFileSync(join(TEMPLATES, "settings.json"), "utf8"));
  const deny: string[] = s.permissions.deny;
  for (const p of ["/tests/acceptance/**", "/REVIEW.md", "/scripts/check.sh", "/.claude/hooks/**", "/.claude/settings.json"]) {
    assert.ok(deny.includes(`Edit(${p})`), `Edit(${p}) denied`);
  }
  assert.deepEqual(deny.filter(r => r.startsWith("Write(")), [], "no Write(...) rules: Claude Code never matches them");
  for (const c of ["git reset --hard*", "git clean *", "git branch -D *", "git update-ref *", "git worktree remove --force*", "gh pr merge *"]) {
    assert.ok(deny.includes(`Bash(${c})`), `Bash(${c}) denied`);
  }
  const hook = s.hooks.Stop[0].hooks[0];
  assert.equal(hook.type, "command");
  assert.match(hook.command, /"\$CLAUDE_PROJECT_DIR\/\.claude\/hooks\/bfw-stop\.sh"/);
  assert.ok(hook.timeout >= 120 && hook.timeout <= 600);
});

test("S3 settings.local.json takes exactly the run's two scripts out of the sandbox, by their full path", () => {
  const s = JSON.parse(readFileSync(join(TEMPLATES, "settings.local.json"), "utf8"));
  // no wildcard before the script name: a worker could write a script that matches one
  assert.deepEqual(s.sandbox.excludedCommands, ["node {{SCRIPTS}}/driver.ts *", "node {{SCRIPTS}}/ledger.ts *"]);
  assert.deepEqual(Object.keys(s), ["sandbox"]);
});

test("S2 the settings template is already as prettier writes it, so a repo that lints with prettier passes", () => {
  const text = readFileSync(join(TEMPLATES, "settings.json"), "utf8");
  assert.match(text, /^    "allow": \[\n      "mcp__claude-code-remote__archive_session",\n/m);
});

test("S4 settings let a worker edit, commit, push its bfw/ branch and run the checks, and a runner session run its script, without a prompt, and still deny force and main", () => {
  const s = JSON.parse(readFileSync(join(TEMPLATES, "settings.json"), "utf8"));
  const allow: string[] = s.permissions.allow;
  const deny: string[] = s.permissions.deny;
  for (const r of ["Edit", "Write", "Bash(git add *)", "Bash(git commit *)", "Bash(git push origin bfw/*)", "Bash(sh scripts/check.sh*)", "Bash(git restore --source=refs/bfw/runners *)", "Bash(node .bfw/runner.ts *)"]) {
    assert.ok(allow.includes(r), `${r} allowed`);
  }
  // no allow rule pushes anything but a bfw/ branch
  assert.deepEqual(allow.filter(r => r.startsWith("Bash(git push") && r !== "Bash(git push origin bfw/*)"), []);
  for (const r of ["Bash(git push --force*)", "Bash(git push *--force*)", "Bash(git push * -f*)", "Bash(git push * +*)", "Bash(git push origin main*)"]) {
    assert.ok(deny.includes(r), `${r} denied`);
  }
});

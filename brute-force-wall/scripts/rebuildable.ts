// What a build or install recreates, which cleanup may delete: the ledger's judge of a finished
// worktree's ignored files, and finish-run's of the build output merges set aside.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";

// Ignored folders and files that a build or install recreates, matched by name anywhere in a
// worktree. A repo adds its own under "## Rebuildable" in BRUTE_FORCE_WALL.md.
export const REBUILDABLE = ["node_modules", "dist", "build", "out", "target", ".venv", "venv", "__pycache__", ".pytest_cache", ".mypy_cache", ".ruff_cache", ".next", ".nuxt", ".svelte-kit", ".turbo", ".parcel-cache", ".gradle", "coverage", ".DS_Store", ".cc-writes"];

// The list items under "## Rebuildable" in the main checkout's BRUTE_FORCE_WALL.md (not the
// worktree's, which the worker could edit): lines that start with "- `name`". A name in prose
// doesn't count, so "never list `.env`" can't make .env deletable.
export function repoRebuildable(repo: string): string[] {
  const file = join(repo, "BRUTE_FORCE_WALL.md");
  if (!existsSync(file)) return [];
  const section = /^## Rebuildable[ \t]*\n([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(readFileSync(file, "utf8"))?.[1] ?? "";
  return [...section.matchAll(/^[ \t]*[-*][ \t]+`([^`/\s][^`\s]*?)\/?`/gm)].map(m => m[1]!).filter(n => !n.includes("/"));
}

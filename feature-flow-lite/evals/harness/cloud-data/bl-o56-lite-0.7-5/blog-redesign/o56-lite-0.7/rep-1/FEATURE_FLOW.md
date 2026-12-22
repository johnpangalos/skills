# Feature Flow: blog.pangalos.dev

## Kind

Website: a personal blog. Astro 6 (server output, Cloudflare adapter), MDX posts, React 19 with react-aria-components, Tailwind 3, TypeScript.

## Checks

- Full: `pnpm lint` (prettier and eslint) and `pnpm test`, as in CI; then `pnpm build`.
- Targeted: `pnpm vitest run src/lib/posts.test.ts`
- Run it: `pnpm build`, then `pnpm preview --port <port>`. No credentials needed; only `/admin/login` and public pages render without them.

## Conventions

- Commit subjects are short and imperative; there is no changelog.
- Unit tests sit next to the code as `*.test.ts(x)` and run in jsdom. There are no browser tests in the repo.
- No ternaries (CLAUDE.md): use if statements or early returns.
- Colours come from the CSS variables at the top of `src/styles/global.css`, exposed as Tailwind names in `tailwind.config.cjs`. Both themes are set there.
- New component for posts: `src/components`, plus its descriptor in `src/pages/admin/new/_components/jsxComponentDescriptors.tsx` and the insert menu in `MdxEditorField.tsx`.
- Dependency versions are pinned exactly.

## Standing criteria

- 360px wide without sideways scrolling, in both themes.
- Text contrast meets WCAG AA in both themes; motion is off under `prefers-reduced-motion`.
- Pages load nothing from other hosts, apart from videos a post embeds.
- `src/content` changes only when the request is about a post.
- Post front matter is free text: a missing or odd date must not break a page.

## Reviewer checklist

- Measure text boxes against the viewport, not only `scrollWidth`: `.page` clips sideways overflow, so cut-off text doesn't show up as scrolling.
- Keyboard navigation and visible focus, including tooltips and the theme button.
- Tooltips open on hover, on focus, and on tap with a phone user agent.
- The `theme` cookie is honoured in the server's HTML, including an unknown value.
- Nothing decorative looks interactive.
- Draft posts stay off the home page and out of the newer/older links.

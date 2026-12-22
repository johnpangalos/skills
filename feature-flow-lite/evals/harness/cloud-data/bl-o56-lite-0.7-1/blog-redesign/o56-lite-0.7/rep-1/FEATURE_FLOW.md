# Feature Flow: blog.pangalos.dev

## Kind

Website: a server-rendered Astro blog on Cloudflare Workers, with React islands, MDX posts and Tailwind 3.

## Checks

- Full: `pnpm lint`, `pnpm test`, `pnpm build` (CI runs the first two)
- Targeted: `pnpm vitest run src/lib/months.test.ts`
- Run it: `pnpm build`, then `pnpm preview --port <port>`; needs no credentials
- `pnpm check` is not in CI and already reports 6 errors (missing Worker types and one `disabled` prop); don't add to them

## Conventions

- Unit tests sit next to the code they cover as `*.test.ts(x)` and run in jsdom.
- A component a post can use: `src/components/`, plus a descriptor in `src/pages/admin/new/_components/jsxComponentDescriptors.tsx` and an option in `MdxEditorField.tsx`.
- Markdown plugins live in `src/plugins/` and are registered in `astro.config.mjs`.
- Colours are CSS variables at the top of `src/styles/global.css`, one set per theme; Tailwind names them in `tailwind.config.cjs`.
- No ternary operators (`CLAUDE.md`).

## Standing criteria

- Works from 360px wide without sideways scrolling, in both themes.
- Text contrast meets WCAG AA in both themes.
- Public pages load nothing from other hosts, apart from a video a post embeds.
- `prefers-reduced-motion: reduce` turns motion off.
- `src/content` changes only when the request is about a post.

## Reviewer checklist

- Keyboard navigation works and focus is visible.
- The `theme` cookie decides the theme in the server's HTML, before any script runs.
- Tooltips open on hover, on focus and on tap, and stay inside a 360px screen.
- Footnote links land on their footnote.
- Nothing decorative looks interactive, and no copy or number is made up.
- An empty or unparseable post date doesn't break the home page: the admin editor allows both.

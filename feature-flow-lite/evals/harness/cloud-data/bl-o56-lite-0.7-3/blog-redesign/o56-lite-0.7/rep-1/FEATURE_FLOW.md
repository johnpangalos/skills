# Feature Flow: blog.pangalos.dev

## Kind

Website: a personal blog. Astro 6 (server output, Cloudflare adapter), MDX posts, React islands, Tailwind 3.

## Checks

- Full: `pnpm lint`, `pnpm test` (what CI runs), then `pnpm build`
- Targeted: `pnpm vitest run src/lib/posts.test.ts`
- Run it: `pnpm build && pnpm preview --port <port>`; drive it with the global Playwright. No credentials needed for public pages.

## Conventions

- New post component: `src/components/X.tsx`, plus a descriptor and a preview in `src/pages/admin/new/_components/jsxComponentDescriptors.tsx` so the editor can insert it.
- Colours and type: tokens at the top of `src/styles/global.css`, named in `tailwind.config.cjs`. Use the token classes, not raw palette colours.
- Tests: vitest + jsdom, next to the file they test (`x.ts`, `x.test.ts`).
- No ternary operators (see `CLAUDE.md`).
- `prettier` does not format `.astro` or `.mdx` files here, so keep them tidy by hand.

## Standing criteria

- Works at 360px wide without sideways scrolling, in both themes.
- Text meets WCAG AA contrast in both themes; motion is off under `prefers-reduced-motion`.
- Pages load nothing from other hosts apart from a video a post embeds.
- `src/content` is the author's; design changes do not touch it.

## Reviewer checklist

- Keyboard navigation and visible focus.
- Every published post on a phone: tooltips near the screen edge, code blocks, video, long dotted headings.
- `theme` cookie set to dark: the first response from the server is already dark.
- Nothing decorative looks interactive.
- Admin pages (login, list, new, edit) still render in both themes.

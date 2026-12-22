# Feature Flow: blog.pangalos.dev

## Kind

Website: a personal blog. Astro 6 (SSR on Cloudflare) with React islands, Tailwind 3, MDX posts.

## Checks

- Full: `pnpm lint`, `pnpm test` (both in CI), `pnpm build`
- Targeted: `pnpm vitest run src/components/TooltipReact.test.tsx`
- Run it: `pnpm build`, then `pnpm preview --port <port>`; public pages and `/admin/login` need no credentials

## Conventions

- Tests sit next to the file they cover, as `*.test.ts(x)`, and run in jsdom.
- A component posts can use: `src/components/`, plus the editor's
  `jsxComponentDescriptors.tsx` and `MdxEditorField.tsx` under `src/pages/admin/new/_components/`.
- Colours are CSS variables in `src/styles/global.css`, set per theme and named in
  `tailwind.config.cjs`; `src/styles/contrast.test.ts` checks them.
- No ternaries (see `CLAUDE.md`).

## Standing criteria

- No sideways scrolling at 360px wide, in both themes.
- Text contrast meets WCAG AA in both themes.
- Pages load nothing from other hosts, apart from videos a post embeds.
- `src/content` changes only when the request is about a post.

## Reviewer checklist

- Keyboard navigation and visible focus, including tooltips and the theme button.
- Tooltips on desktop (hover, focus) and with a phone's user agent (tap).
- The `theme` cookie is honoured in the server's HTML, with no flash.
- Nothing decorative that looks interactive; motion off under `prefers-reduced-motion`.

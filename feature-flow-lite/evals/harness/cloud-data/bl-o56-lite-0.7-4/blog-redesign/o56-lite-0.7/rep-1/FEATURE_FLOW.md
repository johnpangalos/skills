# Feature Flow: blog.pangalos.dev

## Kind

Website: Astro 6 (server output, Cloudflare adapter), React islands, Tailwind 3, MDX posts.

## Checks

- Full: `pnpm lint`, `pnpm test` (what CI runs), then `pnpm build`
- Targeted: `pnpm vitest run src/components/DotTitle.test.tsx`
- Run it: `pnpm build`, then `pnpm preview --port <port>`; no credentials needed. Playwright is not a dependency, so browser probes live outside the repo. Restart the preview after every build, or assets return 500.

## Conventions

- Component used by posts: `src/components/<Name>.tsx` with `<Name>.test.tsx` beside it; also registered in `src/pages/admin/new/_components/jsxComponentDescriptors.tsx`.
- Markdown behavior: plugin in `src/plugins/`, wired up in `astro.config.mjs`.
- Colors, fonts: CSS variables in `src/styles/global.css`, exposed as Tailwind names in `tailwind.config.cjs`. Light and dark differ only in the variables.
- Fonts: woff2 plus its license in `src/fonts/`.
- No ternary operators (`CLAUDE.md`).

## Standing criteria

- `src/content` is not edited by design or code changes.
- 360px wide without sideways scrolling, in both themes.
- Text contrast meets WCAG AA in both themes.
- Pages request nothing from other hosts, apart from videos embedded by posts.
- Animation only under `prefers-reduced-motion: no-preference`.
- The `theme` cookie is read on the server, so the first HTML already has the right theme.

## Reviewer checklist

- Keyboard navigation and visible focus, including tooltips and footnotes.
- Every published post, on desktop and phone, in both themes; drafts still redirect.
- Tooltips by hover, by keyboard and by tap (the tap path is chosen by user agent).
- Nothing decorative that looks interactive.
- Admin pages, signed in: list, new, edit.

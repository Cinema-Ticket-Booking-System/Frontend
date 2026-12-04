TASK: T-21, T-22 | STATUS: In Review (tracker updated; pending user review; Sheet sync pending)

- FILES: src/pages/customer/{MovieCatalogPage,MovieCardPreview}.jsx, src/components/customer/{CustomerNavbar,CustomerFooter,PageContainer,MovieCard,index}.js(x), src/layouts/CustomerLayout.jsx, src/App.jsx, docs/TASK_TRACKER.md, docs/ai/repo-map.md
- DONE: T-21 shell (navbar w/ search + My Tickets badge + profile menu + mobile drawer, footer, PageContainer/PageHeader/SectionHeading, base MovieCard, /dev/movie-cards) and T-22 catalog (navbar is sole nav/search surface — page tabs and page search removed; removable `?search=` chip; catalog-wide genre pills with per-tab counts and disabled zero-match pills, format/rating options disabled when absent from the tab; featured hero w/ today's sessions; grid wired to getMovies + getShowtimes seat counts; sold-out/coming-soon states; empty state)
- VERIFY: npx eslint src/pages/customer src/components/customer src/App.jsx (pass); npm run build (pass); browser: identical 11 genre pills on both tabs (Now Showing counts 1/2/1/1/0/2/0/0/1/2/0, Coming Soon 8/11/3/0/2/0/3/3/0/6/1), zero-match pills disabled, formats/ratings disabled when absent, Sci-Fi → 2 titles + Reset, 390/1440 layouts
- BLOCK: none
- NEXT: User review of T-21/T-22, then T-23 movie details & showtimes screen (`/movies/:id` still Placeholder)

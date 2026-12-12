# PlacePilot AI Performance Audit

The dashboard now streams independent sections from authenticated PostgreSQL reads and uses the browser query cache on return visits. The initial page prioritizes the KPI summary, recent applications, and upcoming interviews. Recommendations, charts, coding and GitHub statistics, and the checklist can finish independently.

## What delayed dashboard data

- The dashboard waited for the full analytics response before showing KPIs, recent applications, or interviews. The service retrieved every matching application and its status history, all interviews and offers, and several widget datasets. The largest cost was the volume of rows and text read, materialized by Prisma, and processed in JavaScript.
- Recommendations took the first three results from a response that scored and returned up to 50 full saved listings. Long descriptions dominated the response size. The visibility query also scanned unrelated listings in the benchmark database.
- Next.js started automatic navigation prefetches for visible links in the sidebar and dashboard. The first dashboard visit downloaded Recharts alongside the shell and started a full notification-center request. The notification request could process reminders before responding.
- The layout and dashboard both resolved the current session when rendering a page. Each REST request also performed its own authentication. Those checks protect private data. The optimized read paths share the page's validation within the server render and avoid fetching preferences and memberships they never use.

## Before and after measurements

| Dashboard measure | Before | After |
| --- | ---: | ---: |
| Cold desktop KPI visibility, median | 3.23 s | **0.93 s** |
| Cold desktop recent applications and interviews, median | 3.23 s | **0.93 s** |
| Cold desktop recommendations, median | 1.60 s | **0.93 s** |
| Warm return to dashboard, median | 66 ms | **29 ms** |
| Initial dashboard API requests, median | 3 | 1 |
| Completed automatic route prefetch requests in the cold sample, median | 57 | 0 |
| Encoded JavaScript transferred in the cold sample, median | 383,482 bytes | 256,300 bytes |
| Cold desktop LCP, median | 0.88 s | 0.98 s |
| Cold desktop CLS, median | 0.238 | <0.001 |
| Slowest interaction per desktop run, median | 112 ms | 104 ms |
| Lighthouse mobile performance score | 60 | 87 |
| Lighthouse mobile LCP | 4.27 s | **3.82 s** |
| Lighthouse mobile CLS | 0.123 | <0.001 |
| Lighthouse mobile Total Blocking Time | 1,010 ms | 126 ms |

All five optimized warm return runs completed within 33 ms and served the existing dashboard data without an API request. In the cold desktop runs, the slowest observed interaction was 120 ms. The Lighthouse mobile LCP remained above the 2.5 s target.

| Authenticated endpoint | First request before | First request after | Warm median before | Warm median after | Response bytes after |
| --- | ---: | ---: | ---: | ---: | ---: |
| Full analytics | 1,059 ms | 446 ms | 900 ms | **165 ms** | 100,713 |
| Full saved opportunities | 47 ms | 41 ms | 28 ms | 26 ms | 482,798 |
| Dashboard summary | — | 31 ms | — | **17 ms** | 382 |
| Dashboard pipeline | — | 13 ms | — | **12 ms** | 1,467 |
| Dashboard recommendations | — | 19 ms | — | **16 ms** | 655 |
| Header notification menu | — | 16 ms | — | 11 ms | 52 |

The full analytics response retains its existing fields. The dashboard uses the compact response shapes, so the 483 KB saved-list response leaves the dashboard's critical path. One representative warm summary response spent 4.5 ms on authentication and 5.3 ms on the data read. The representative warm full analytics response spent 9.4 ms on authentication and 133.5 ms on the data step.

## Implemented changes and files

| Area | Change | Files |
| --- | --- | --- |
| Dashboard | Server-side TanStack hydration, an 80 ms wait budget for the initial summary, independent Suspense boundaries, conditional reads based on widget preferences, and on-demand charts. The desktop sidebar retains the persistent layout, prefetches the Dashboard return route, and waits for pointer or keyboard intent before warming other routes. | [Dashboard route](../frontend/src/app/%28dashboard%29/dashboard/page.jsx), [dashboard components and query options](../frontend/src/features/dashboard/), [app shell](../frontend/src/components/layout/app-shell.jsx), [command palette](../frontend/src/components/layout/command-palette.jsx) |
| Analytics and opportunities | PostgreSQL computes KPI counts and chart data. Latest lists project their rendered fields. The default analytics endpoint retains its response shape, while its response-time average uses SQL and its recent lists are bounded. The report view omits dashboard widgets. The compact recommendations read returns three listings, and the saved list supports paging. | [Dashboard service](../backend/src/server/services/dashboard.js), [analytics service](../backend/src/server/services/analytics.js), [opportunities service](../backend/src/server/services/opportunities.js), [analytics route](../backend/src/api/v1/analytics/route.js), [opportunities route](../backend/src/api/v1/opportunities/route.js), [API options](API.md#dashboard-and-list-response-options) |
| Query cache and navigation | Query hashes include the authenticated user ID, and the workspace provider owns the cache. Most queries retain unused data for 15 minutes and refresh stale results in the background. Mutations invalidate the records and dashboard sections they affect. Sign-out clears the query and Next.js router caches through a full document transition and notifies other open workspace tabs. | [Query provider](../frontend/src/components/shared/query-provider.jsx), [query defaults](../frontend/src/lib/workspace-query-client.js), [API reads](../frontend/src/lib/api-query.js), [sign-out handling](../frontend/src/lib/workspace-sign-out.js), [job query options](../frontend/src/features/jobs/job-queries.js) |
| Database and authentication | The Prisma client is shared per runtime. Protected layouts share authentication within one React server render. API calls retain independent session, suspension, expiration, and MFA checks. The migration indexes application owner, archive state, and recent order, plus opportunity owner visibility. | [Session service](../backend/src/lib/session.js), [API authorization](../backend/src/server/services/api-context.js), [page session](../frontend/src/lib/page-session.js), [Prisma client](../backend/src/lib/prisma.js), [migration](../backend/prisma/migrations/20261209212000_workspace_read_indexes/migration.sql) |
| Workspace pages | Cancellable cached reads cover applications, placements, interviews, offers, coding, DSA, resumes, mocks, roadmaps, integrations, recruiter contacts, analytics, calendar, portfolio, notifications, settings, tasks, the assistant, and role consoles. Reports and Developer Profiles load chart code on demand. Security settings obtain the MFA state from the session response and load QR generation only during setup. | [Workspace routes](../frontend/src/app/%28dashboard%29/), [Applications](../frontend/src/features/applications/), [DSA](../frontend/src/features/dsa/), [Roadmap](../frontend/src/features/roadmap/), [admin](../frontend/src/app/admin/), [coordinator](../frontend/src/app/coordinator/) |
| External integrations | Dashboard reads use stored snapshots for GitHub and coding profiles. GitHub README and AI requests have bounded provider waits. A linked GitHub handle can request a background refresh through Inngest, and its worker checks the stored integration version before replacing the snapshot. The notification menu defers reminder processing when using Next.js without Inngest. | [Provider integration code](../backend/src/server/integrations/), [Inngest jobs](../backend/src/jobs/functions.js), [notification service route](../backend/src/api/v1/notifications/route.js), [Next.js notification route](../frontend/src/app/api/v1/notifications/route.js), [coding statistics](../backend/src/api/v1/coding/statistics/route.js) |

## PostgreSQL query plans

PostgreSQL 18 `EXPLAIN (ANALYZE, BUFFERS)` was run on the local benchmark data. These are individual query timings and shared-block hits.

| Limited list | Before the migration | After the migration |
| --- | --- | --- |
| Six recent applications | Sequential scan and top-N sort, 2.536 ms, 1,001 shared blocks | Backward index scan over the user's unarchived records, 0.101 ms, 5 shared blocks |
| Three visible opportunities | Sequential scan and top-N sort, 3.585 ms, 626 shared blocks | Owner bitmap index scans and top-N sort, 0.126 ms, 10 shared blocks |

## Measurement method

Both production builds used the same isolated PostgreSQL database with 5,000 generated applications, 20,000 status entries, 500 interviews, and 15,005 opportunities in addition to the development seed. Browser runs started in a new signed-in Chromium context. The desktop lab used five runs, 4× CPU throttling, and 65 ms of added network latency. The warm test followed **Dashboard → Applications → Dashboard** with the browser and TanStack cache intact. The API timings came from ten authenticated loopback requests per endpoint. The first call was the first observed hit to that endpoint after login. The warm value is the median of the following nine.

Lighthouse used its default simulated mobile profile. The browser lab also captured Event Timing for the interactions it exercised. A production INP percentile requires interaction data from real visits, and Lighthouse reports Total Blocking Time as a lab proxy. [Chrome DevTools Performance reference](https://developer.chrome.com/docs/devtools/performance/reference), [Web Vitals measurement guide](https://web.dev/articles/vitals-measurement-getting-started)

## Functional verification

- Production build, source and test lint checks, and both Prisma migrations completed successfully on local PostgreSQL.
- The Vitest suite passed all 29 tests. The analytics integration test compares the compact sections against the original analytics contract, exercises filtered reporting, verifies bounded field selection, and checks isolation between users.
- All five Playwright tests passed against the production server. Coverage includes hidden dashboard widgets, a failed chart request alongside working KPIs, cross-tab sign-out, email auth without JavaScript, unauthenticated access, onboarding, application CRUD, resume upload and download, CSV export, and account deletion.
- Authenticated browser smoke checks opened 27 route and role combinations across the student workspace, coordinator portal, and admin console without uncaught page errors.

## Deployment and remaining limits

Run `npm run db:migrate:deploy` against the deployment database before rollout so the new read paths have their indexes. Keep the pooled and direct database URLs pointed at the same database. The comparison used a local application process and database. Hosted cold starts, pool sizing under concurrency, real-device Web Vitals, and third-party service latency require deployment telemetry.

GitHub and Codeforces live synchronization, LinkedIn OAuth, employer feeds, and cloud AI were outside the authenticated local performance comparison. Codeforces retains its provider-required delay between explicit synchronization requests. LeetCode and other coding services without an authorized public API continue to use manual tracking. The audit reused the browser query cache, Prisma connection pool, and existing integration infrastructure.

## Application-wide follow-up · 11 December 2026

The follow-up baseline includes the dashboard work documented above. The audit traced the Next.js App Router pages and role layouts, browser queries, REST handlers, Prisma projections, authenticated route guards, provider waits, fonts, and initial JavaScript. The production browser traces showed the greatest delays in the content needed for Applications, DSA, Career Calendar, and Resume Studio.

| Area | Finding and change | Files |
| --- | --- | --- |
| Applications | The browser waited for hydration to fetch the first board, the list selected descriptions and relations the tracker never displayed, and row links started speculative route requests. A cold document now preloads the signed-in user's first board into TanStack Query. Filtered pages use the same compact API projection and pagination. Row links still navigate through Next.js. | [Applications route](../frontend/src/app/%28dashboard%29/applications/page.jsx), [query options](../frontend/src/features/applications/application-query.js), [tracker](../frontend/src/features/applications/applications-workspace.jsx), [job prefetch options](../frontend/src/features/jobs/job-queries.js), [applications API](../backend/src/api/v1/applications/route.js), [application service](../backend/src/server/services/applications.js) |
| DSA | The page loaded the overview twice because server hydration and the browser used different cache keys. Both now share one query definition. The revisions, planner, sheets, guide, and problem drawer load on demand. Superseded reads can be canceled. The backend reuses the server session's timezone, overlaps catalog readiness with timezone lookup when required, and limits curriculum progress reads to the selected problems. | [DSA route](../frontend/src/app/%28dashboard%29/dsa/page.jsx), [query options](../frontend/src/features/dsa/dsa-queries.js), [workspace](../frontend/src/features/dsa/dsa-workspace.jsx), [curriculum](../frontend/src/features/dsa/dsa-curriculum-accordion.jsx), [planner](../frontend/src/features/dsa/dsa-planner-panel.jsx), [drawer](../frontend/src/features/dsa/dsa-problem-drawer.jsx), [revisions](../frontend/src/features/dsa/dsa-revisions-panel.jsx), [DSA service](../backend/src/server/services/dsa.js), [workspace navigation](../frontend/src/components/layout/app-shell.jsx) |
| Career Calendar | The UI renders event titles, types, and times plus a separate reminder queue. The old request loaded every event's full reminder relation and serialized descriptions. The workspace response projects the rendered fields and the queue. The page reuses one date formatter and skips date filtering in Agenda. | [Calendar route](../backend/src/api/v1/calendar/route.js), [Calendar page](../frontend/src/app/%28dashboard%29/calendar/page.jsx) |
| Resume Studio | The list loaded full saved versions and three analyses per resume. The workspace request selects IDs for the existing version count, the displayed fields of the most recent ATS analysis, and the resume draft text used for the preview and print. Download links still use the owner-checked detail route. | [Resume API](../backend/src/api/v1/resumes/route.js), [Resume Studio](../frontend/src/app/%28dashboard%29/resumes/page.jsx) |
| Dashboard | The Refresh button now owns the query-status subscription, so query state changes do not re-render the entire dashboard. The checklist could also request the KPI summary while that section was still streaming. It now subscribes to the shared summary data without starting its own request. The dashboard retains independent sections and viewport-based chart loading. | [Dashboard client](../frontend/src/features/dashboard/dashboard-client.jsx), [dashboard regression test](../frontend/tests/e2e/dashboard-performance.spec.js) |
| In-process cache | Expired GitHub and Codeforces profile snapshots could stay in the fallback cache when their keys were never read again. Writes now sweep expired entries at most once per minute. | [Redis fallback](../backend/src/lib/redis.js) |
| Mobile layout | The application view tabs and long session user-agent strings caused horizontal page scrolling at 390 px. Tabs wrap and session rows can shrink within the viewport. | [Application view controls](../frontend/src/features/applications/applications-workspace.jsx), [Security sessions](../frontend/src/app/%28dashboard%29/settings/security/page.jsx), [mobile regression test](../frontend/tests/e2e/workspace-performance.spec.js) |

Private workspace data uses the existing TanStack cache scoped by user ID, the existing mutation invalidation paths, and the existing sign-out clearing behavior. The three new workspace views are opt-in and keep session validation, ownership, rate limits, and `Cache-Control: no-store`. Their authentication checks skip profile and institution joins they do not use. The application list server read uses the same rate limit as its REST endpoint. No schema changes or dependencies were added in this follow-up. [Workspace API options](API.md#dashboard-and-list-response-options), [cache defaults](../frontend/src/lib/workspace-query-client.js), [DSA regression test](../frontend/tests/e2e/workspace-performance.spec.js)

### Query plans

On PostgreSQL 18, both first-page application plans used the existing owner and archive index. Projecting the tracker fields reduced the estimated row width from **1,672 bytes to 125 bytes** and the incremental sort's peak memory from **89 KB to 32 KB** in the paired plans. Execution took **0.867 ms and 0.166 ms**, respectively, excluding planning. The Calendar workspace eliminated the nested read of 1,600 reminders, which took **2.045 ms** in a representative plan. The retained 40-row reminder queue used its existing user and schedule index and took **0.072 ms**. The event projection took **0.394 ms**. These are representative local SQL plans. The API measurements include authentication, query execution, serialization, and the local HTTP round trip.

### Production lab comparison

The before and after builds used the same isolated PostgreSQL workload, with 5,002 applications, 20,005 history entries, 501 interviews, 15,007 opportunities, 400 calendar events, 1,600 reminders, 20 resumes, and 200 resume versions. These fixtures were used for testing only. Each cold result is the median of four fresh signed-in Chromium contexts with a 1440 × 1050 viewport, 4× CPU throttling, and 65 ms of added latency. Content readiness is the first animation frame after the expected main content appears. Warm navigation measures the return click with the browser and query caches intact and throttling turned off. API timings are medians of eight requests after one warm-up request. JSON sizes are uncompressed and JavaScript sizes are encoded browser resource sizes.

The production baseline was recorded before the code changes against the same isolated fixture database. The earlier baseline and candidate measurements ran while multiple preview servers competed for CPU, so their page timings are directional. After the final build was corrected, it was measured again with one preview server running. The final-build column reports that clean single-server run and should not be read as a tightly controlled before/after percentage.

| Page | Cold content readiness | Desktop LCP | Initial encoded JavaScript |
| --- | ---: | ---: | ---: |
| Dashboard | 1.37 s → 0.68 s | 1.09 s → 0.66 s | 256,670 → 257,593 bytes |
| Applications | 2.93 s → 0.66 s | 0.64 s → 0.63 s | 291,916 → 292,312 bytes |
| DSA | 5.44 s → 1.28 s | 6.21 s → 1.41 s | 301,735 → 274,537 bytes |
| Calendar | 5.10 s → 2.29 s | 0.78 s → 0.51 s | 274,743 → 272,832 bytes |
| Resume Studio | 3.38 s → 1.75 s | 3.52 s → 1.86 s | 273,334 → 273,065 bytes |

In the single-server final run, warm Dashboard return was **33 ms** and warm DSA return was **211 ms**, with zero data API calls on those return clicks. Applications' first list came from the server-hydrated query cache. Cold DSA visits made zero overview requests after hydration. Final route CLS stayed below **0.001** in these samples. Do not use the earlier 20.6% aggregate page comparison as a production uplift claim because the baseline and candidate runs had CPU contention and the final single-server run used a separate measurement pass.

| API read | Before | After | JSON bytes before → after |
| --- | ---: | ---: | ---: |
| Dashboard summary | 98 ms | 21 ms | 381 → 381 |
| Applications, first 20 records | 84 ms | 14 ms | 176,681 → 6,541 |
| DSA overview | 141 ms | 31 ms | 84,110 → 84,110 |
| Calendar | 1,021 ms | 17 ms | 2,828,186 → 54,242 |
| Resume Studio | 110 ms | 17 ms | 1,861,586 → 139,086 |

The large Calendar and Resume Studio payload reductions improved the APIs. Their full browser content still arrived in 5.12 s and 3.58 s respectively in the matched throttled run. Their data reads start after the browser mounts the pages. DSA and Resume Studio remained above the desktop LCP target in this run.

The final mobile Lighthouse run recorded a performance score of **0.92**, LCP of **2.99 s**, CLS **0**, and TBT **185.5 ms**. It loaded the dashboard stylesheet, fonts, and scripts. The earlier baseline recorded LCP of **3.19 s** and TBT **114.5 ms**; the final LCP is about 6% lower, while TBT regressed by about 62%. A prior release-candidate run recorded LCP of **2.25 s**, so the final run did not reproduce that result. Lighthouse scores and timings are lab observations, not production guarantees. The benchmark and Lighthouse JSON are in [the local measurement directory](../tmp/performance/).

### Release verification

- The final Next.js production build passed for all 79 static pages and listed routes. Frontend lint and all **38 backend tests** passed. In the final production Playwright run, **7 of 8 tests passed**: email auth with and without JavaScript, onboarding and application CRUD, upload security, CSV export, dashboard isolation and cross-tab sign-out, DSA cold-cache navigation, and mobile layout. The long DSA workflow timed out selecting `Revision Required` after its inline status control was clicked; the trace shows the option menu did not open. This remains an unresolved UI or browser-test failure. React and React DOM both resolved to 19.3.1.
- All **40 backend tests** passed. The fallback-cache check verified that writes clear expired entries that were never read again and retain live entries. The Vitest sign-up test logged an email-token warning in jsdom. External email delivery was outside the local production tests.
- The browser sweep covered **35 page routes** in **58 role and viewport checks**, including student, coordinator, and admin views. **23 sidebar navigations** retained the document. At 390 px the Application tabs and the Security session rows fit the viewport. The sweep recorded zero uncaught page errors.
- All **100 unauthenticated API checks** returned 401. **48 of 49** remaining API checks passed in the restricted preview, including role restrictions, compact and legacy response parity, account isolation, search, filters, pagination, calendar CRUD, and resume CRUD. The only failure was the live job feed's HTTP 502 when the preview lacked outbound access. A separate probe with outbound access fetched listings from all four Greenhouse boards. The first complete refresh took 3.58 s and the next cached read took 216 ms.

### Measurement limits

These runs measure local Next.js and PostgreSQL with browser throttling. Deployment latency, database behavior under peak concurrent traffic, and real-user INP require production measurements. OAuth round trips, production MFA devices, and real cloud email, storage, and AI credentials were outside the local performance run. Lighthouse Total Blocking Time is reported as a lab responsiveness metric. [Web Vitals measurement guide](https://web.dev/articles/vitals-measurement-getting-started)

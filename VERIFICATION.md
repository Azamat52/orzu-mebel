# Verification

The design and feature upgrades are checked locally with:

- TypeScript and Vite production build.
- Fourteen Node tests: cart/checkout/status rules, working hours, statistics, Redux failure handling and PGlite migration/permissions/stock/idempotency checks.
- Twenty-four Chrome browser tests with mocked Supabase: username login failure/success, account settings, logo persistence, order acceptance, light/dark/system preferences and cross-tab synchronization, mobile bottom navigation, reduced motion, dialog dismissal and focus restoration, full-size catalog photos, viewport reveals and 320/768/1440px overflow checks.
- The prior login upgrade also passed Deno typecheck for `supabase/functions/admin-auth/index.ts`.
- Prettier formatting checks.

The SQL upgrade was executed twice in PGlite to verify repeatability and preservation of existing product stock. Anonymous/authenticated roles cannot read username mappings or change throttle counters; non-admin users cannot register aliases. The service-only counter enforces limits and resets expired windows.

Browser tests use mocked Auth/REST responses and do not prove that the hosted Edge Function, real Supabase credentials, Storage uploads or checkout work. No remote schema or Edge Functions were deployed. During commerce testing, an email signup URL bypassed an incomplete mock and reached the configured Supabase project. The later response was “User already registered” for customer@example.test; an earlier test may have created that account. Account provenance was not established, so no account was deleted. Tests now use a fictitious Supabase URL/key and block every unmatched backend request. Complete the setup in README.md, then verify these live flows against your account.

The feature migration is also executed twice in PGlite. Checks cover owner isolation, database cart/favorites/drafts, stock limits, idempotent checkout, pickup transitions, cancellation restocking, durable order events, overnight working hours and category rename/delete constraints.

Additional browser coverage checks the newest-five carousel, stock error toasts and quantity controls, cart/favorites reload persistence, pickup checkout, URL filters and history, navbar hash updates, category creation/search, statistics filters and geolocation success/denial. Notifications use polling and audio requires a real user gesture; actual OS notification delivery is not certified by these mocked browser tests.

Commerce coverage adds a repeatable PGlite migration with private receipt ownership, payment progression enforcement, rejection/resubmission, promotion date selection and one-time guest account transfer. Browser tests cover the right drawer, card details/PDF submission, promotions, account tabs and a simulated Phoenix WebSocket order event refreshing the table before polling. Real Google OAuth, email delivery, bank transfers, hosted Storage and geocoder responses still require dashboard setup and a live smoke test. The reverse-geocode Edge Function passes Deno type checking.

Account/routing coverage: protected admin URLs redirect to /admin/login and restore safe destinations; hero scrolling clears the URL hash; /auth defaults to registration; customer profile edits and unread/read state survive reload; active/history order filters persist in the URL. A controlled AudioContext test checks the three-note preview, saved sound preferences, new-order playback despite a desktop Notification exception, and no repeat playback after acknowledgement. These tests do not verify physical speakers or device volume.

The notifications migration is executed twice in the database test. Product/promotion generation, private order events, owner-only profile access, per-user read state, denial of direct read-mark writes, and guest notification transfer are checked. New SQL has not been applied to hosted Supabase.

Brand theme update: light/dark primary buttons, body text and muted text pass 4.5:1 contrast checks. The scroll-progress bar is checked at the top/bottom and after document height changes. Browser coverage also verifies mobile auth overflow, visible back-link icons and 44px height, admin promotion-panel padding, and data refresh following an online/reconnect event. Existing simulated WebSocket order updates still pass. Logo assets were not changed. No backend migration is required for this visual update.

Promotion upgrade coverage: percentage/fixed price arithmetic, countdown boundaries and nonnegative clocks, migration reruns, fixed-discount notification text, hidden-category RLS, upcoming-product cart/checkout rejection, and database checkout totals. Browser coverage includes persisted category/product/promotion eye toggles, upcoming product selection, fixed-discount saving, and upcoming → active → ended transitions under a controlled clock. The migration is local only until run in hosted SQL Editor.

Multiple-product promotion checks verify database checkout pricing for a second selected product, repeatable migration application, and checkbox selection persistence. Profile-menu coverage verifies home redirects, hover navigation, database-backed geolocation, and Escape dismissal after location detection. Customer promotion views omit timing details.

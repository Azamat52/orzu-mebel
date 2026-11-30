# OrZu Mebel

A furniture storefront and admin workspace built with React, TypeScript, Vite, React Router, Redux Toolkit, Axios, Supabase and shadcn/ui. The interface is Uzbek. Products, orders, settings and logo are shared through Supabase; no sample catalog or password-free admin access is included.

## Set up your recreated Supabase project

1. Open the new project in Supabase. In **SQL Editor → New query**, paste the entire [fresh installation SQL](supabase/fresh-install.sql) and click **Run** once. It installs the tables, policies, functions, triggers, Storage buckets and Realtime entries together. The older upgrade scripts are already included. This creates an empty shop. Restoring previous orders, images or users requires a backup.
2. In **Authentication → Users**, create a confirmed email/password user for yourself and copy its user UUID. In a **second SQL Editor query**, paste [register-admin.sql](supabase/register-admin.sql), replace `YOUR_AUTH_USER_UUID` with that UUID and click **Run**. Your storefront admin username is `admin`.
3. Enable **Email** and **Anonymous Sign-Ins** under Authentication providers. For Google login, enable Google, enter your OAuth client credentials and register the new project's callback URL in Google Cloud. Set the Supabase Site URL to your frontend and allow its `/auth` redirect URL (also `http://localhost:5173/auth` for development).
4. From the project directory, deploy both Edge Functions with the commands below. Replace `YOUR_PROJECT_REF` with the reference ID from the new project's settings. The [function configuration](supabase/config.toml) applies to both deployments.

   ```bash
   npx supabase login
   npx supabase functions deploy admin-auth --project-ref YOUR_PROJECT_REF
   npx supabase functions deploy reverse-geocode --project-ref YOUR_PROJECT_REF
   ```

   [admin-auth](supabase/functions/admin-auth/index.ts) handles username/password login. [reverse-geocode](supabase/functions/reverse-geocode/index.ts) validates the caller's Auth token before looking up an address. Both use Supabase's hosted server environment variables.
5. Update the URL and publishable key in your local `.env` and frontend host settings using the values for the new project. Restart Vite or rebuild and redeploy the frontend. Visit `/admin/login`, sign in, add your shop details and products, then enable ordering when ready. Test a guest cart and the location button to check the new backend.

## Local development

Use Node.js **22.12 or newer**. Verify these two frontend values in `.env`:

```dotenv
VITE_SUPABASE_URL=https://YOUR_PROJECT_REF.supabase.co
VITE_SUPABASE_PUBLISHABLE_KEY=YOUR_PROJECT_PUBLISHABLE_KEY
```

```bash
npm ci
npm run dev
```

Vite updates the browser as component and style files are saved. Restart it after changing environment variables. For a new checkout, copy `.env.example` to `.env` before entering your configuration.

## Source layout

- `src/App.jsx`: lazy React Router pages and application lifecycle.
- `src/storefront/`: navbar, catalog, hero, cart and tracking.
- `src/admin/`: responsive sidebar/bottom navigation, separate admin pages, editors and settings sections.
- `src/ui/`: shadcn controls, Radix dialogs/sheets, shared logo, loader and empty/error states.
- `src/theme/`: one light/dark/system provider and switcher for the whole application. Preferences persist in this browser and synchronize across tabs; system mode responds to OS changes.
- `src/hooks/useReveal.ts`: viewport-aware staggered entrances for loaded cards and sections, with reduced-motion support.
- `src/lib/`: Axios database/RPC operations, authentication, Storage, error handling and business rules.
- `src/store/`: Redux catalog, settings, cart and notifications.
- `src/styles/`: global primitives, theme tokens, storefront, workspace and motion styles. Components use Tailwind utilities and shadcn variants.
- `supabase/functions/admin-auth/`: server-side username authentication.

The desktop sidebar/mobile navigation and viewport entrance behavior adapt the patterns in [your reference project](https://github.com/Azamat52/Orinboy-Hotdog). Shared shadcn components were reused from that repository and adapted to OrZu. Restaurant-specific reservations, food categories, promotions and payment flows were not imported. Setup follows the [shadcn Vite](https://ui.shadcn.com/docs/installation/vite) and [theme-provider guidance](https://ui.shadcn.com/docs/dark-mode/vite).

## Features and behavior

- Catalog search, categories, sorting, pagination, saved favorites and product details.
- Cart, delivery/pickup checkout and private tracking codes.
- Admin dashboard, product/photo editing, inventory, visibility, featured products, customer summaries and receipts.
- Sequential order statuses, cancellation reasons and stock restoration.
- Store details, order acceptance, logo upload/removal and username/password settings.
- Global light/dark/system modes, page transitions, viewport card entrances and mobile navigation.
- Database-calculated prices, atomic stock reservations and idempotent order retries.

Axios uses the current Supabase token for database/RPC requests with a 15-second timeout; login has a 20-second timeout. Auth and Storage use the Supabase SDK. Storefront refreshes every 20 seconds; admin every 15 seconds. Uploaded photos are public. Unused/replaced uploads remain in Storage and can be removed there after checking that no product or logo references them.

Online payment processing is not included. Payment is arranged with the shop. Guest checkout currently has no CAPTCHA/rate limiting; the new rate limits apply only to admin login. Large catalogs/order histories will require server pagination.

## Formatting and checks

```bash
npm run format
npm run format:check
npm test
npm run build
npm run test:e2e
```

VS Code format-on-save is configured; install the recommended Prettier extension. Browser tests use local Chrome at `/usr/bin/google-chrome`; set `CHROME_PATH` if needed. Browser tests mock Supabase responses and do not create real orders or users. SQL tests use PGlite with simulated Supabase roles. See VERIFICATION.md for their scope.

## Hosting

Build with `npm run build` and deploy `dist` to the frontend host. Set both `VITE_*` variables before building and rebuild when they change. SPA fallback files are included for Vercel/Netlify. Supabase hosts the backend; the Vite frontend is deployed separately.

Before using the updated live site, test a real admin login, product/photo save, logo save, checkout, order tracking, cancellation/stock restoration and sign-out after completing the SQL/function setup.

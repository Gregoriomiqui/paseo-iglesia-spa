# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

A single-page app where a church member registers their family group (up to 5 people) for a church outing. It computes the fee from each person's age, collects the payment voucher (an image) and POSTs everything as JSON to a Make webhook. Make validates the payment, stores the data in Google Sheets and emails a QR ticket. The SPA does not track what happens after the POST.

## Specs (SDD + TDD)

The work is spec-driven: every feature is defined in `specs/` and reviewed before it is implemented, and the tests are written first. When behavior changes, update the spec as well as the code.

- `specs/Especificación técnica: …`: product overview (fares, transport rules, fields, Make flow).
- `specs/SPEC-001: …`: pure TypeScript domain (types, validations, fare engine, `buildMakePayload`). Its test matrix uses the IDs T-, V-, A- and P-.
- `specs/SPEC-002: …`: UI wizard, UX rules and the JSON contract with the Make webhook. Its test matrix uses the IDs U-.
- `specs/SPEC-003: …`: Privacy Policy, consent (`consent.ts`), legal document viewer and the public routes `/privacidad` and `/terminos`. Its test matrix uses the IDs PV-.
- `specs/SPEC-004: …`: Terms and Conditions content and its consistency with fares, limits and transport rules. Its test matrix uses the IDs TC-.
- `specs/SPEC-005: …`: hardening and UX fixes (bank transfer details, submission timeout/retry/deduplication, waiting overlay, voucher compression, stricter RUT/email/fare rules, undo on remove). It adds rows to the existing T-, V-, A-, P-, U- and TC- series instead of using its own prefix.
- `specs/SPEC-006: …`: bus seat limit (65). The wizard reads the taken seats from Supabase once on mount; when the bus is full, "Sí" for transport is disabled except for children under 6, who ride in their guardian's seat. Like SPEC-005, it adds rows to the existing series.
- `specs/SPEC-007: …`: read-only registration lookup at `/inscripcion/{ID_REGISTRO}`, the URL that Make puts in the QR. The SPA calls the RPC `registration_by_id(p_id)`, which masks the RUT and returns the phone only for the principal contact. `subscribers` has RLS and no `anon` policy. Unlike SPEC-006 it does not fail open: on any failure the page shows an error with "Reintentar". It also adds the QR page and Supabase to the Privacy Policy. Its test matrix uses the IDs RL- (plus PV-28 and PV-29).
- `specs/SPEC-008: …`: organizer login (Supabase Auth, email + password) and the `/admin` menu (approve a voucher manually, resend the receipt, both through Make webhooks), plus a group check-in panel on the QR page for admins. Every Supabase Auth user is an admin (public sign-up is disabled); `is_admin()` is the only definition. Authorization happens on the server: the RPC `check_in_registration` checks `is_admin()`, and Make validates the bearer token by calling `is_admin` (D-1, blocks production). Its test matrix uses the IDs AD-.
- `specs/SPEC-009: …`: a third admin card that registers one person exempt from payment. It POSTs `{ participants: [ … ] }` (no voucher, consent or `submissionId`) to a Make webhook with the admin token; `409` means the RUT is already registered. Make stores `ESTADO_PAGO = 'EXENTO'`, which `groupPaymentStatus` counts as confirmed. Its test matrix uses the IDs EX-.
- `specs/SPEC-010: …`: organizer search and check-in in `/admin` (tabs "Check-in" and "Gestión"). A registration is found by ID or RUT, typed or scanned (receipt QR or ID card QR); the RPC `registration_ids_by_rut` (admins only) turns a RUT into its `ID_REGISTRO`, so the whole group is shown. The ID card QR format is still unverified (D-1). Its test matrix uses the IDs BU-.

Test names start with the matrix ID (e.g. `it('V-17: …')`), so `pnpm exec vitest run -t "V-17"` runs one spec case.

Language convention: code identifiers (types, interfaces, fields, functions) are in **English**. User-facing text (labels, error messages), the `Sex` values (`'femenino' | 'masculino'`, sent as-is to Make) and test descriptions are in Spanish.

## Commands

Package manager is **pnpm**.

- `pnpm dev`: Vite dev server with HMR
- `pnpm test`: Vitest in watch mode. `pnpm test:run` runs once.
- `pnpm exec vitest run src/domain/rut.test.ts`: a single test file. Add `-t "<name>"` to run a single test.
- `pnpm lint`: ESLint
- `pnpm build`: `tsc -b` type-check, then a production build to `dist/`

The webhook URL and API key come from `VITE_MAKE_WEBHOOK_URL` and `VITE_MAKE_API_KEY` in `.env.local` (`*.local` is gitignored). The key is sent in the `x-make-apikey` header. If either is missing, submission fails with a visible error and no request is made. Every `VITE_*` value is shipped in the public bundle, so the API key is a filter, not a secret, and the Make scenario must validate what it receives.

The admin actions POST to `VITE_MAKE_APPROVE_URL`, `VITE_MAKE_RESEND_URL` and `VITE_MAKE_EXEMPT_URL` with the same API key plus `Authorization: Bearer <Supabase access token>`. Do not set them in production until the Make scenarios validate that token (SPEC-008 D-1).

The bus seat count comes from Supabase through `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (publishable key only, never `service_role`). The SPA calls the RPC `transport_seats_taken()`, which returns only `count(*)` of `public.transport`. The table has RLS and no `anon` policy, so passenger rows stay private (the SQL is in SPEC-006 §3). If either variable is missing or the call fails, the count is `null` and nothing is blocked (fail-open).

## Architecture

The code is split into layers, and imports only point downward (components → infra → domain; `content` is a leaf that components and domain tests may read):

- `src/domain/`: pure TypeScript with no React or DOM imports. It holds:
  - `types.ts`, which defines `Participant`, `PaymentData` and `MakePayload`;
  - one module per concern (`rut`, `email`, `phone`, `voucher`, `fares`, `participant`, `emailSuggestions`, `consent`, `transport`, `registrationLookup`, `exemptRegistration`, `adminSearch`, `makePayload`), each with a colocated `*.test.ts`;
  - `testUtils.ts`, with fixtures for valid participants (`makeParticipant`, `makeAdditional`).
- `src/content/`: static content as typed data, with no React imports. `legal/` holds the Privacy Policy and the Terms and Conditions as `LegalDocument` objects (SPEC-003, SPEC-004) plus the organization's data, and `transportRules.ts` is the single source for the transport rules. It must not import from `components/`.
- `src/infra/`: browser I/O. `compressVoucher` shrinks vouchers over 1 MB to a ≤ 2000 px JPEG, `fileToDataUrl` turns the voucher into base64 and `submitRegistration` does the `fetch` POST (120 s timeout, because Make checks the voucher image before it answers; `SubmitError` with a `kind`, `Idempotency-Key` header). `supabaseClient.ts` holds the shared Supabase client (publishable key). It persists and refreshes the admin session in `localStorage`; without a session, requests go out as `anon`. `adminAuth.ts` wraps sign-in, sign-out, the session and the `is_admin` RPC; `adminActions.ts` (`approveVoucher`, `resendReceipt`) POSTs to Make with a 30 s timeout and returns `ok`, `unauthorized`, `not_found` or `error`, and `registerExempt` (120 s) returns `ok`, `unauthorized`, `duplicate` or `error`; `checkIn.ts` (`setCheckIn`) calls `check_in_registration`; `registrationSearch.ts` (`findRegistrationIdsByRut`) calls `registration_ids_by_rut`; `qrScanner.ts` wraps the `qr-scanner` library, loaded with `import()` only when the camera opens. None of them throw. `fetchSeatsTaken` (`transportAvailability.ts`) calls the Supabase RPC with a 5 s timeout and returns `null` on any failure. `fetchRegistration` (`registrationLookup.ts`) calls `registration_by_id` with a 5 s timeout and returns `found`, `not_found` or `error`. Automatic retry stays off while `MAKE_DEDUPLICATES` is `false`: flip it only once the Make scenario ignores a repeated `submissionId`.
- `src/components/`: React components, built so that each one is responsible for one thing:
  - `RegistrationWizard` owns all form state: participants, the current step index (the payment step is `participants.length`), payment data, submission status, and which participants have their errors revealed.
  - `ParticipantStep` is keyed by participant id, so every navigation remounts it. Its mount effect is what implements the "auto-focus on Nombre" rule. It computes errors with `validateParticipant` and shows them for touched fields, or for all fields once they have been revealed.
  - `PaymentStep` deliberately does not auto-focus.
  - `RegistrationWizard` also keeps two refs for submission: `inFlight` (a synchronous guard against double clicks, since the disabled button only appears after a re-render) and `submissionId` (a UUID reused on retries and reset whenever participants or payment data change). It mounts `SubmittingOverlay`, a modal `<dialog>` that blocks the page, only while submitting.
  - `RegistrationLookupPage` (route `/inscripcion/:id`, keyed by id) validates the UUID before querying and owns the loading, not found, error and found states. When the session is admin it shows `CheckInPanel`, which saves and then reloads the registration (no optimistic state).
  - `useAdminSession` (a hook in a non-component module) gives each page its own copy of the session state (`loading`, `signed_out`, `not_admin`, `admin`, `error`); pages stay in sync through `onAuthChange`. `AdminPage` (route `/admin`, not linked from the public site) renders `AdminLoginPage` or `AdminMenu` from it.
  - `AdminMenu` keeps both tab panels mounted (the inactive one `hidden`). `CheckInSearch` owns search, scanning (`QrScannerView`), the result and the `Toast`, and reuses `RegistrationDetails` and `CheckInPanel` from the QR page.
- `src/ui/`: `styles.ts` holds shared Tailwind class strings for inputs and buttons, and `format.ts` has `formatCLP`.

Design tokens (colors and fonts) live in the `@theme` block of `src/index.css` and are used as utilities such as `bg-mist`, `bg-brand`, `border-field` and `font-display`. The palette comes from the church logo (`public/logo.png`, a resized copy of the high-resolution original in `brand/ISO ACYM LA FLORIDA.png`, which is kept outside `public/` so it is not shipped):
- `ink`: navy;
- `brand`: the logo's teal, darkened so white button text reaches 5.4:1;
- `lagoon`: the logo's teal as is, used only as a background behind `ink` text;
- `ocean`: steel blue.

Amounts (`formatCLP`) always use `font-display`: the body font, Atkinson Hyperlegible, draws a slashed zero that looks odd in prices.

When changing colors, keep the WCAG AA contrast ratios noted in the comments next to each token. Styles use **only Tailwind CSS v4** through `@tailwindcss/vite`: no Styled Components, CSS-in-JS or extra CSS files. Fonts are loaded from Google Fonts in `index.html`.

## Gotchas

- Vitest runs without `globals`. That is why `src/test/setup.ts` registers RTL's `cleanup` and the jest-dom matchers. Import `describe`, `it`, etc. from `vitest`.
- The test environment is jsdom, which has no `scrollIntoView`, so calls to it use optional chaining.
- TS flags:
  - `verbatimModuleSyntax`: use `import type` for type-only imports.
  - `erasableSyntaxOnly`: no `enum`, `namespace` or constructor parameter properties.
  - `noUnusedLocals` / `noUnusedParameters`: unused code fails the build.
- `react-refresh` lint: component files must export only components. Shared constants and types go in non-component modules (e.g. `components/types.ts`).

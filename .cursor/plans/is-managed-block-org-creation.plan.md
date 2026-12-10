# Managed instance — block dashboard org creation — Implementation Plan

## Context

Some self-hosted deployments (e.g. PropertyOS-integrated Documenso) are **fully provisioned** via the Hono internal APIs (`/api/internal/users`, `/api/internal/users/:userId/organisations`). Operators should not create additional organisations from the Remix dashboard, tRPC, or self-serve signup.

This is an **instance-level** feature flag, separate from the existing per-row `organisation.isManaged` column (integration-managed org policy for writes).

**Naming:** `IS_MANAGED()` reads `NEXT_PUBLIC_IS_MANAGED === 'true'` (same pattern as `IS_BILLING_ENABLED`, `IS_DOCUMENSO_CLOUD`).

## Related Docs

- None yet — optional follow-up: `docs/design/managed-instance.md` describing internal-only provisioning.

## Decision

| Area | Decision |
|------|----------|
| Env | `NEXT_PUBLIC_IS_MANAGED=true` enables managed mode; default off |
| Server guard | Shared `assertDashboardOrganisationCreateAllowed()` → `AppErrorCode.FORBIDDEN` with plain-language message |
| tRPC | Block `organisation.create` and `admin.organisation.create` when managed |
| Signup / OAuth | On managed instances, **skip** default personal org in `onCreateUserHook` unless `personalOrganisation` is supplied (internal provision) |
| Lib safety | `createOrganisation` accepts `organisationCreationContext: 'dashboard' \| 'internal'` (default `dashboard`); asserts when `dashboard` + `IS_MANAGED()` |
| Internal allowlist | `provisionInternalUser`, `createInternalOrganisationForUser`, and hook path with explicit `personalOrganisation` pass `internal` |
| UI | Hide all “Create organisation” affordances when `IS_MANAGED()`; adjust empty states |
| Admin UI | Hide `AdminOrganisationCreateDialog` on user admin page when managed (admin tRPC still blocked server-side) |

## Non-goals

- Changing per-org `isManaged` dashboard write guards (already implemented).
- Blocking **team** creation unless separately requested.
- New internal API routes (reuse existing provision + organisations POST).

## Git

Create a feature branch before Phase 0 (from up-to-date `fork` — upstream integration branch for this repo):

```bash
git checkout fork
git pull
git checkout -b feat/is-managed-block-org-creation
```

Maintainer shorthand: `co fork` · `pull` · `co -b feat/is-managed-block-org-creation`

## Phase summary

| Phase | Title | Depends on | Parallelizable |
|-------|--------|------------|----------------|
| 0 | Foundation: env + assertions | — | no |
| 1 | Server + tRPC + signup guards | 0 | no |
| 2 | Dashboard UI hide create org | 0 | yes (with Phase 1 after 0 only; needs `IS_MANAGED` constant) |
| 3 | Playwright + docs | 1 | no |

Phase 2 can start once Phase 0 lands (UI only needs `IS_MANAGED()`). Phase 3 needs Phase 1.

---

### Phase 0 — Foundation: `IS_MANAGED` + assertion helper [parallelizable: no]

**Depends on:** none

**Goal:** Single source of truth for the instance flag and a reusable server assertion with unit tests.

**Files (6):**

| File | Change |
|------|--------|
| `packages/lib/constants/app.ts` | Add `IS_MANAGED = () => env('NEXT_PUBLIC_IS_MANAGED') === 'true'` |
| `packages/lib/constants/app.test.ts` | Test true/false/unset for `IS_MANAGED` |
| `packages/lib/server-only/organisation/assert-managed-instance-organisation-create-allowed.ts` | **New** — export message constant + `assertDashboardOrganisationCreateAllowed()` |
| `packages/lib/server-only/organisation/assert-managed-instance-organisation-create-allowed.test.ts` | **New** — throws `FORBIDDEN` when managed; no-op when not |
| `packages/tsconfig/process-env.d.ts` | `NEXT_PUBLIC_IS_MANAGED?: string` |
| `.env.example` | Document `# NEXT_PUBLIC_IS_MANAGED="true"` |

**Tasks:**

- [ ] Add `IS_MANAGED()` next to other instance flags in `app.ts`
- [ ] Implement assertion (do not confuse with `organisation.isManaged` message copy)
- [ ] Colocated vitest with env stub pattern used elsewhere in `packages/lib`

**Done when:**

- [ ] `cd packages/lib && bun test constants/app.test.ts server-only/organisation/assert-managed-instance-organisation-create-allowed.test.ts` passes
- [ ] `bun run typecheck --filter @documenso/lib` passes

**Standalone prompt:** Implement Phase 0 of `.cursor/plans/is-managed-block-org-creation.plan.md`. Add `NEXT_PUBLIC_IS_MANAGED` / `IS_MANAGED()`, assertion module + tests, env types and `.env.example`. No tRPC or UI yet.

---

### Phase 1 — API and signup guards [parallelizable: no]

**Depends on:** Phase 0

**Goal:** Dashboard and self-serve paths cannot create organisations when managed; internal APIs still can.

**Files (7):**

| File | Change |
|------|--------|
| `packages/trpc/server/organisation-router/create-organisation.ts` | Call `assertDashboardOrganisationCreateAllowed()` at start of mutation |
| `packages/trpc/server/admin-router/create-admin-organisation.ts` | Same assertion at start |
| `packages/lib/server-only/organisation/create-organisation.ts` | Add `organisationCreationContext?: 'dashboard' \| 'internal'` (default `dashboard`); assert when dashboard + managed |
| `packages/lib/server-only/organisation/create-organisation.ts` | `createPersonalOrganisation` forwards `organisationCreationContext` (new option, default `dashboard`) |
| `packages/lib/server-only/user/create-user.ts` | In `onCreateUserHook`: if `IS_MANAGED()` and no `personalOrganisation`, skip personal org; if `personalOrganisation` set, call `createPersonalOrganisation` with `organisationCreationContext: 'internal'` |
| `packages/lib/server-only/internal-api/create-internal-organisation-for-user.ts` | Pass `organisationCreationContext: 'internal'` into `createPersonalOrganisation` |
| `turbo.json` | Add `NEXT_PUBLIC_IS_MANAGED` to global env passthrough if missing |

**Tasks:**

- [ ] Ensure `provisionInternalUser` → `createUser({ personalOrganisation: … })` still creates org on managed instances (hook uses `internal` context)
- [ ] Grep `createOrganisation(` / `createPersonalOrganisation(` for any other dashboard callers; guard or mark `internal` intentionally

**Done when:**

- [ ] With `NEXT_PUBLIC_IS_MANAGED=true`, tRPC `organisation.create` returns `FORBIDDEN` (manual or Playwright in Phase 3)
- [ ] With same env, `POST /api/internal/users/:userId/organisations` with valid internal secret still returns 201
- [ ] `bun run typecheck --filter @documenso/lib` and `@documenso/trpc` pass

**Standalone prompt:** Implement Phase 1 of `.cursor/plans/is-managed-block-org-creation.plan.md`. Guard tRPC create routes, add `organisationCreationContext` to org create lib, adjust signup hook and `create-internal-organisation-for-user`. Internal provision must keep working.

---

### Phase 2 — Hide dashboard “Create organisation” UI [parallelizable: yes]

**Depends on:** Phase 0 (Phase 1 recommended before merge so UI cannot be bypassed)

**Goal:** No visible create-org entry points when `IS_MANAGED()`.

**Files (7):**

| File | Change |
|------|--------|
| `apps/remix/app/components/dialogs/organisation-create-dialog.tsx` | Return `null` when `IS_MANAGED()`; ignore `action=add-organisation` deep link |
| `apps/remix/app/routes/_authenticated+/settings+/organisations.tsx` | Omit header action when managed (or rely on dialog returning null) |
| `apps/remix/app/components/general/settings-org-switcher.tsx` | Hide “Create organisation” footer button |
| `apps/remix/app/components/general/org-menu-switcher.tsx` | Hide “Create Organisation” link |
| `apps/remix/app/routes/_authenticated+/dashboard.tsx` | Replace empty-state CTA with copy directing users to admin/support; hide create link |
| `apps/remix/app/components/general/billing-plans.tsx` | Gate `IndividualPersonalLayoutCheckoutButton` / org-creation checkout path when managed |
| `apps/remix/app/routes/_authenticated+/admin+/users.$id.tsx` | Hide `AdminOrganisationCreateDialog` when `IS_MANAGED()` |

**Tasks:**

- [ ] Search `rg 'add-organisation|Create organisation|OrganisationCreateDialog'` and fix any remaining hits

**Done when:**

- [ ] With `NEXT_PUBLIC_IS_MANAGED=true`, signed-in user sees no create-org buttons on settings orgs, org menu, dashboard empty state, billing upgrade org flow
- [ ] `bun run typecheck --filter @documenso/remix` passes

**Standalone prompt:** Implement Phase 2 of `.cursor/plans/is-managed-block-org-creation.plan.md`. Import `IS_MANAGED` from `@documenso/lib/constants/app` and hide all create-organisation UI listed in the plan.

---

### Phase 3 — E2E + environment docs [parallelizable: no]

**Depends on:** Phase 1

**Goal:** Regression coverage and operator documentation.

**Files (3):**

| File | Change |
|------|--------|
| `packages/app-tests/e2e/api/managed-instance-organisation-create.spec.ts` | **New** — with managed env flag: tRPC create forbidden; internal POST succeeds |
| `packages/app-tests/e2e/admin/rules/admin-rules-engine.spec.ts` | If needed: skip or branch `admin.organisation.create` example when `IS_MANAGED` (or use separate describe with env) |
| `apps/docs/content/docs/self-hosting/configuration/environment.mdx` | Document `NEXT_PUBLIC_IS_MANAGED` |

**Tasks:**

- [ ] Reuse existing internal API test helpers + `NEXT_PRIVATE_INTERNAL_SECRET` pattern from `internal-users` specs
- [ ] Document that public signup on managed instances does not auto-create a personal org unless provisioned internally

**Done when:**

- [ ] `CI=true bun run test:dev --filter '@documenso/app-tests' -- e2e/api/managed-instance-organisation-create.spec.ts` passes locally
- [ ] Environment doc table includes the new variable with default `false`

**Standalone prompt:** Implement Phase 3 of `.cursor/plans/is-managed-block-org-creation.plan.md`. Add Playwright coverage for managed instance org creation policy and document the env var in self-hosting configuration.

---

## Operator checklist (after all phases)

1. Set `NEXT_PUBLIC_IS_MANAGED=true` on the Remix/worker deployment (rebuild client if using Docker bake).
2. Ensure `NEXT_PRIVATE_INTERNAL_SECRET` is set; provision users/orgs via internal APIs only.
3. Verify dashboard has no create-org UI and tRPC returns `FORBIDDEN`.
4. Existing users with zero orgs (edge case) need internal provision — document for support.
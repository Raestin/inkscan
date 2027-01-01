# InkScan personal reads

This function uses its own short-lived or rotating bearer credential. Deploy only as inkscan-donut with gateway verify_jwt=false and the handler's authentication check intact. Never put the raw token, binding or generated public catalog in Git. The demo has its own endpoint and credential.

## Deployment inputs

Use Node 22 in the repo. Run node tools/donut-catalog.cjs with the current Scryfall default cards JSONL gzip file and an output path outside the repo. The builder also uses the app's three public catalogs and supplemental promo records. Generate catalog.ts for the deployment bundle by exporting the resulting base64 string as the constant packed. Refresh the index after card catalog updates. Unknown printing IDs remain visible with an unmatched flag.

Supply a separate deployment-only binding.ts exporting the constant binding with uid (verified personal account UUID), hash (lowercase SHA-256 hex of a new random 32-byte lowercase hex token as UTF-8 without whitespace), and expires (UTC ISO timestamp). Supply only index.ts, core.mjs, catalog.ts and binding.ts. Supabase provides SUPABASE_DB_URL. No changes to database policies or client app are needed.

## Manual GitHub Actions deploy

Workflow: `.github/workflows/deploy-inkscan-donut.yml` (Actions tab → "Deploy inkscan-donut (manual)" → Run workflow). It never runs on push or PR. It runs the read-API tests, generates `catalog.ts` from the public Scryfall default-cards bulk file plus the app's public catalogs, writes `binding.ts` from a repo secret, validates both, deploys only `inkscan-donut` with `--no-verify-jwt --use-api` (handler authentication stays intact), smoke-checks that an unauthenticated request returns 401, and always deletes the generated files from the runner.

Repo secrets Brian sets himself in GitHub: repo → Settings → Secrets and variables → Actions → New repository secret. Never paste these values in chat.

| Secret | Value | Where it comes from |
| --- | --- | --- |
| `SUPABASE_ACCESS_TOKEN` | Supabase personal access token | Supabase dashboard → Account → Access Tokens → Generate new token |
| `SUPABASE_PROJECT_REF` | `fzavmefambwdhnzmbvxv` | Project ref in the Supabase dashboard URL / function URL |
| `INKSCAN_DONUT_BINDING_TS` | Full contents of the deployment-only `binding.ts` file | The existing file in the Mac worktree `supabase/functions/inkscan-donut/binding.ts`; Brian copies it himself. It exports `binding` with `uid`, `hash` (SHA-256 hex of the bearer token), and `expires`. |

Run order: first run with `dry_run` checked (default) — this builds and validates the bundle and deploys nothing. For a real deploy, run from `main`, uncheck `dry_run`, and type `deploy-inkscan-donut` in the confirm box. If any secret is missing, the workflow fails naming the missing secret (never its value).

## Rotation and revocation

Current credential expires 2027-04-01; rotate before then (reminder set for 2027-03-15). Rotation: generate a new random 32-byte lowercase hex token, compute its SHA-256 hex digest, update the `INKSCAN_DONUT_BINDING_TS` repo secret with the new `hash` and a fresh `expires` (same `uid`), run the workflow dry-run first, then deploy for real, register the new raw token in Muse's secure connector flow (never chat), and verify the prior token returns 401 while the new token reads the correct scope.

Rotate by deploying a fresh digest and expiry, checking the prior key returns 401 and the new key reads the correct scope. Revoke immediately by disabling the function or deploying an expired binding. Removing a connector alone does not invalidate a copied token. Never accept the raw token in a query parameter.

## Checks

Run node --test donut-read.test.cjs. Live checks should verify 401 for missing, demo and invalid bearer values, 405 for writes, 400 for scope selectors, and 404 for inaccessible deck IDs. Compare the complete paginated deck set and personal printing quantities against owner-only totals without logging records. Verify RLS remains active in the read-only transaction. A household ownership change or disabled account must stop access.

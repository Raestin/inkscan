# InkScan personal reads

This function uses its own short-lived or rotating bearer credential. Deploy only as inkscan-donut with gateway verify_jwt=false and the handler's authentication check intact. Never put the raw token, binding or generated public catalog in Git. The demo has its own endpoint and credential.

## Deployment inputs

Use Node 22 in the repo. Run node tools/donut-catalog.cjs with the current Scryfall default cards JSONL gzip file and an output path outside the repo. The builder also uses the app's three public catalogs and supplemental promo records. Generate catalog.ts for the deployment bundle by exporting the resulting base64 string as the constant packed. Refresh the index after card catalog updates. Unknown printing IDs remain visible with an unmatched flag.

Supply a separate deployment-only binding.ts exporting the constant binding with uid (verified personal account UUID), hash (lowercase SHA-256 hex of a new random 32-byte lowercase hex token as UTF-8 without whitespace), and expires (UTC ISO timestamp). Supply only index.ts, core.mjs, catalog.ts and binding.ts. Supabase provides SUPABASE_DB_URL. No changes to database policies or client app are needed.

## Rotation and revocation

Rotate by deploying a fresh digest and expiry, checking the prior key returns 401 and the new key reads the correct scope. Revoke immediately by disabling the function or deploying an expired binding. Removing a connector alone does not invalidate a copied token. Never accept the raw token in a query parameter.

## Checks

Run node --test donut-read.test.cjs. Live checks should verify 401 for missing, demo and invalid bearer values, 405 for writes, 400 for scope selectors, and 404 for inaccessible deck IDs. Compare the complete paginated deck set and personal printing quantities against owner-only totals without logging records. Verify RLS remains active in the read-only transaction. A household ownership change or disabled account must stop access.

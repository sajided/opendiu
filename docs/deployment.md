# Deployment

The live site is https://opendiu.themathaypoka.workers.dev. It runs on Cloudflare Workers as plain files, with no server code.

## Publish a change

Merge it into `main`. Cloudflare then builds the site and publishes it. Contributors don't need a Cloudflare account.

**Anything that reaches `main` goes live.** Cloudflare doesn't wait for the GitHub check, so `main` is protected on GitHub: every change needs a pull request, and the `check` job must pass before it can be merged. This applies to administrators too. The rule is under **Settings**, then **Branches**.

## Check that it worked

1. On GitHub, open the commit on `main`. Both of these should have a green tick:
   - `check`: lint and build
   - `Workers Builds: opendiu`: the Cloudflare build and deployment
2. Open the live site and look at what changed. Reload if you see the old version.
3. Open Home, Settings and an unknown address such as `/nope`.

[Testing](testing.md) has the full list of things to check.

## If the build fails

The previous version stays live. To find the cause:

1. In the Cloudflare dashboard, open **Workers & Pages**, then `opendiu`.
2. Select **Deployments**, then **View build history**, and open the failed build to read its log.
3. Run `pnpm install --frozen-lockfile` and `pnpm build` on your computer to see whether it fails there too.

| Problem | Likely cause |
| --- | --- |
| Lockfile is out of date | `package.json` changed without `pnpm-lock.yaml`. Run `pnpm install` and commit both. |
| Wrangler asks for a newer Node.js | The version in `.node-version` is too old |
| Worker name doesn't match | `name` in `wrangler.jsonc` must be the same as the project name in Cloudflare |
| Every page shows a 404 | The build command isn't `pnpm build`, or `wrangler.jsonc` doesn't point to `./out` |

If it was a temporary problem, such as a network error, select **Retry build**.

## Undo a bad release

1. In the Cloudflare dashboard, open `opendiu`, then **Deployments**.
2. Select the three dots beside the last good version, then **Rollback**.
3. Revert the bad change on `main` as well. Otherwise the next merge publishes it again.

## Set it up from scratch

Follow this to move OpenDIU to another Cloudflare account, or to run your own copy.

1. In the Cloudflare dashboard, open **Workers & Pages** and select **Create application**, then **GitHub**.
2. Give Cloudflare access to only this repository, and select it.
3. Enter these settings, then select **Save and Deploy**:

   | Setting | Value |
   | --- | --- |
   | Project name | `opendiu`, the same as `name` in `wrangler.jsonc` |
   | Production branch | `main` |
   | Build command | `pnpm build` |
   | Deploy command | `npx wrangler deploy` |

4. If the address changes, update it in `README.md`, in this file and on the GitHub page.

Profiles and wallpapers are saved in each student's browser for one address. If the address changes, students have to enter them again.

At least two trusted people should have access to the Cloudflare account, so the site doesn't depend on one person.

## Limits

- Next.js features that need a server don't work, such as server actions, redirects and default image optimisation. `cacheComponents` and `partialPrefetching` can't be used with a static export either.
- Cloudflare's free plan allows 20,000 files per deployment, and 25 MiB per file. Each page creates several files, so plan for this before giving thousands of question papers a page each.
- The free plan includes 3,000 build minutes a month and runs one build at a time.

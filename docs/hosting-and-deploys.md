# Which host serves the site

The public site at al-ghaib.us.ci is served by a Cloudflare Pages project,
`wrldline-news-live` (also reachable at wrldline-news-live.pages.dev). It builds
the repository `bader11pq-sys/Wrldline-news` on every push to `main` and
publishes the repository root as static files.

GitHub Pages builds the same repository in parallel, and it also still holds
al-ghaib.us.ci as a custom domain. Nothing reads that copy: the Cloudflare
project answers for the hostname. Two consequences have each cost time:

- A green GitHub Pages deployment proves nothing about what readers see. On
  2026-12-29 its deployment finished successfully at 13:32Z while the live site
  was still serving the previous edition.
- The "TLS certificate is being provisioned / Detected a change to DNS settings"
  banner in the repository's Pages settings is noise, not signal. It comes from
  that dormant copy and does not affect readers, who are served over HTTPS by
  Cloudflare.

The domain configuration is deliberately left as it is. A dormant parallel copy
is harmless, and live infrastructure is not worth changing without a need.
Revisit only if the GitHub Pages copy starts interfering again.

## Verifying a publish

Verify the thing readers load, not the merge:

1. Fetch the live page and look for the change: the lead pick id in
   `https://al-ghaib.us.ci/` and in `/content/front-page.json`. Both are served
   from the same Pages deployment, so they agree.
2. Check the Pages deployment itself: Cloudflare dashboard, Workers & Pages,
   wrldline-news-live, Deployments. The production row must show the new commit
   and a green status. `https://wrldline-news-live.pages.dev/` serves the same
   deployment on its own hostname, which separates a Pages problem from a
   custom-domain or DNS problem.

## When a build fails

A failed Pages build leaves the previous edition live and produces no other
symptom. On 2026-12-29 the deployment for `cecbb99` failed in the `initialize`
stage before it cloned the repository ("build failed to initialize in time"),
and two preview builds from the same day failed the same way, while the git
history and GitHub Pages both looked healthy. Retrying the deployment in the
dashboard fixed it: the retry cloned the repository in nine seconds and deployed
seven seconds later.

So when the live page is stale after a merge, check the Pages deployment status
first and retry it before looking anywhere else.

See also `docs/homepage-picks.md` for how the picks edition itself is produced and merged.

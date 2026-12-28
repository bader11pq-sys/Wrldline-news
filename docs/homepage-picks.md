# The homepage picks block

The five stories at the top of the homepage are the only news content a renderer
without JavaScript sees, so they are kept current by a scheduled job rather than
by hand. On 2026-12-28 the block was still the edition of 2026-12-16, twelve days
old, which is what made this necessary.

## How it works

1. `scripts/front-page-refresh.mjs` reads the newest WRLDLINE originals from the
   public feed RPC, keeps the five that carry a reviewed English edition and fit
   the generator's limits, and rewrites `content/front-page.json`. It then runs
   `scripts/build-dossiers.mjs`, so the file and `index.html` move together.
2. `.github/workflows/refresh-front-picks.yml` runs that every four hours. When
   the edition actually moved it pushes a branch, opens a pull request and turns
   on auto-merge. When nothing moved it exits quietly.
3. A pull request opened by the workflow is opened by `github-actions[bot]`, and
   GitHub does not start workflow runs for events caused by the repository's own
   token. So the checks on that PR wait for a maintainer to approve them.

## What a merger does

Every time the refresh opens a PR:

1. Read the diff. It must be exactly two files, `content/front-page.json` and
   `index.html`, and the JSON change must only replace the five picks and the
   edition date. Anything else in the diff means something other than the refresh
   touched the branch, and it should be closed rather than merged.
2. Click **Approve workflows to run** on the checks panel. Without this the
   required checks never run and auto-merge never fires.
3. If GitHub says the branch must be updated, click **Update branch**. That is
   normal when main moved since the refresh ran.
4. Let auto-merge do the merge. Do not merge past a failing check, and do not use
   an admin merge.

## The manual override

A `"pinned": true` at the top level of `content/front-page.json` means the
newsroom chose these five by hand. The refresh script then does nothing at all,
scheduled or manual. Remove the flag when the selection should go back to
following the newest originals.

## When it breaks

The job exits quietly when the edition is current, so a green run does not prove
a PR was made. Check the run's log line: it either says `front page: edition …`
with the five ids, or `front page: already current`. If it fails, the step log
names which of the three moved parts failed: the RPC read, the generator
validation, or the push and PR creation.

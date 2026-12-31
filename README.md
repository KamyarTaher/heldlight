# Heldlight

Create a backlit name card that lifts as a single sheet of paper. Type a name, see which pieces would fall out, then choose where the light should pass. Print the card or share a design another person can change.

By Kamyar Taher · [MIT license](LICENSE) · Personal Expression

The sample cards are fictional. Editing, simulating a cut, sharing a recipe and exporting all work without an account or a database.

**Try the two stars.** Open [US with six squares](https://heldlight.amplify.app/#v1.twins.US) and [US with eight](https://heldlight.amplify.app/#v1.twins.US.m6). Look between the points of the stars. In the second card a 2 mm opening sits below the bridge. Change US to WE and the opening stays put. Both US cards have 1,688 mm of cut lines. Their worst simulated single cuts release 31 and 33 squares respectively.

**Print the eight-square design.** [A4 guide](examples/twins-pinned-a4.pdf) · [US Letter guide](examples/twins-pinned-letter.pdf) · [SVG](examples/twins-pinned.svg). Each PDF has the full card at the top and both bridge designs at actual size for practice on scrap.

**Check the two simulated cuts.** [Amplify skill and installation record](docs/toolkit-evidence.md) · [Gen 3 migration](migrations/20261228110410_test_a_paper_bridge.sql) · [Visitor-role tests](tests/tear.test.ts). These SQL checks run locally during testing. The static editor does its own calculation in the browser.

![Heldlight showing NOOR with three centers saved on an alpine card, local build](examples/studio.png)

## Run it

Use Node.js 24 LTS and npm from this directory. The static Hosting build also supports Node.js 22.18 or later in the 22.x line. Vitest 5 needs a newer runtime than Node.js 20.

```sh
npm ci
npm run check
npm run dev
```

Open [127.0.0.1:3000](http://127.0.0.1:3000). The dev server binds to loopback. `npm run check` runs strict TypeScript, Vitest and the production Next.js static export. Run `npm test` to repeat just the tests. The production files go in `out/`. Serve them over HTTP, since double-clicking the HTML will lose the root-relative scripts. No database or environment file is needed for this path.

## A one-minute experiment

1. Choose **Without bridges**. In NOOR the centers of both O’s and the R fall out. Select **Lit card**. All three stay in place after restoring six squares of paper. [Open the cut file](examples/noor.svg).
2. Choose **Try the two stars** (or **US** under **Try another card**), then **Compare separate paths**. To keep your own lettering with the twin stars, choose **Twin stars** under **Scenery**. Hung on its own shortest route, each star takes five squares, ten in total. The two stars can share one route to the rim for six. Some designs have several equally short separate routes, so that first count describes the routes drawn. Only the shared count is a proven minimum. The export always uses the shared route. [Open this cut file](examples/twins.svg).
3. In **Lit card**, switch on **Keep light between the stars**. Preserving that patch of light costs two extra squares. Switch it off to go back to six. For finer control choose **Move bridges** and pin the orange square directly between the stars. With a keyboard, choose a letter or the stars, focus the grid, and use the arrow keys and Space. Use **Remove last pin** or **Clear pins** to return to the original card before the next step.
4. Choose **Tear test**. It simulates cutting one restored square and shows what would fall out in orange. Tap a yellow bridge square, step through them with the arrow keys or **Previous** and **Next**, or pick a coordinate. On an unpinned US card, column 43, row 10 releases a 13-square star. **Pin this light and reroute** keeps that square open and recalculates the bridges, eight squares here. The simulation alone never changes the SVG.
5. Choose **Cut guide** to preview the lines. **Download SVG** gives black lines for cutting by hand. **Download plotter SVG** holds the same geometry in two groups, black openings and a red trim, so a cutter that sorts by color can run the trim last. Set that order in your cutter’s software. No plotter has been tested. **Preview** on the lit card compares lamp light, daylight and two backing colors. It never changes the file.
6. Copy the design link, open it in a new tab, change the name, and download the SVG or print. The page address follows every change, so a reload keeps the card. The link uses a versioned URL fragment, for example `#v1.twins.US`. The text is visible to anyone who receives it. The server receives no fragment on the page request. A link to your own loopback server only works on your computer.

The design measures **168 × 108 mm**. Print on A4 or US Letter in portrait at 100% with browser headers, footers and “fit” disabled. Check the recipe and restored square count above the drawing. For the opening between the stars, look for `#v1.twins.US.m6` and **8 squares restored**. Both SVG filenames include `pinned-8` for this version. Measure the 50 mm reference line before cutting. Cut openings before trimming the outer rectangle. Test the paper and cutter on scrap. No physical cut has been made yet. Grid connectivity cannot predict tears, grain, tool width or alignment.

## Architecture

- [Patterns](lib/pattern.ts) draw a custom 36-glyph alphabet and four scenes into an 84 × 54 grid of 2 mm cells. The input accepts 1–6 A–Z letters or digits. Other input shows a validation message and blocks export. Changing the lettering clears its pins. Changing scenery keeps compatible letter pins.
- [The solver](lib/solver.ts) flood-fills paper from the frame with four-neighbor adjacency. A diagonal touch gives no support. Existing paper costs zero, each restored opening costs one, and pins forbid restoration. The solver contracts the frame and splits independent regions. For each region it computes a minimum node-weighted Steiner tree by terminal-subset dynamic programming and bucketed shortest paths. A second flood checks the result.
- Each vertex state joins two smaller terminal sets, subtracting the common vertex cost once, then extends to all other vertices by shortest paths. The full terminal set at the frame gives the minimum cost. Splitting regions is exact because they can meet only at the free frame. Memory is proportional to `2^k × V` and work to `3^k × V` on this bounded-degree grid, with `k` islands in a region and `V` vertices. Grids above 96 × 64, more than seven coupled islands or more than 1,400,000 estimated merge steps per region are outside the solver’s contract. Impossible locks and over-budget groups return no export.
- [Vector export](lib/export.ts) traces oriented boundaries, merges straight edges and writes the openings before trim. [The studio](app/studio.tsx) renders the result locally. There is no font download, AI call, telemetry service, file upload or account wall in the editor. Once the page has loaded, editing and every export keep working if the network drops. On HTTPS or loopback, wait for “Offline reload is ready.” under the export buttons (also noted inside **How to cut**) before disconnecting. Reload the same design link in that browser to restore its name, scene and pins. A first visit, blocked storage or cleared site data needs a connection. The optional database checks always need a connection.
- [Database proof](migrations/20261227232000_sheet_proofs.sql) independently counts the paper reachable from the frame with a recursive PostgreSQL query. It validates the edition, borders, mask dimensions, protected openings and restored area. A torn border or a covered pin gets a verdict that says why. Malformed input is an error. It checks connectivity only. Minimality is a property of the solver. A public table of fixed sheet dimensions is read-only under row-level security. Draft rows are invisible. The function uses caller privileges and stores no designs.
- [The client](lib/proof.ts) uses the documented Gen 3 visitor Data API over HTTPS, with a loopback exception for local development. An explicit click under **How to cut your card** sends three masks encoding the artwork, including its lettering, to `POST /rest/rpc/prove_sheet`. The [tear test](app/tear.tsx) also offers an explicit check at `POST /rest/rpc/test_bridge`, passing the intact masks and one restored cell index. The [second migration](migrations/20261228110410_test_a_paper_bridge.sql) validates the original card, removes the chosen square in memory and counts disconnected paper again. No call happens on page load, typing or export. Errors and disagreements are reported separately. Normal editing works during an outage.

## Optional Amplify Gen 3 local check

Install a current AWS CLI v2 with `amplifygen3` and start Docker or Finch. See the [existing project workflow](https://docs.aws.amazon.com/amplify/latest/userguide/backend-local-workflow.html) and [Data API documentation](https://docs.aws.amazon.com/amplify/latest/userguide/backend-data-api-http.html). The CLI downloads its local image on first use. Its local commands require no AWS account.

Stop the plain Next.js dev server first. The backend is already declared in [amplify.jsonc](amplify.jsonc). Use this project as-is.

```sh
aws amplifygen3 local run
```

In a second terminal in this directory, run the following.

```sh
aws amplifygen3 local migration list
npm run check:amplify-local
```

Open the CLI’s displayed app URL, expand **How to cut your card**, and choose **Cross-check with PostgreSQL**. NOOR should report 3,755 connected paper cells. The smoke script reads only the loopback endpoint from `amplify.local.json`, uses the documented local visitor key, checks the before and after masks, expects a covered pin to be refused and confirms that a cut at column 35, row 21 detaches 45 paper squares. The two local migrations must both be applied. Stop with `aws amplifygen3 local stop`.

The CLI supplies `AMPLIFY_BACKEND_URL` and `AMPLIFY_BACKEND_PUBLISHABLE_KEY` to the dev server and deployment build. The static page deliberately exposes this public pair. Keep all AWS account credentials out of browser code. Keep `.amplify/`, `.secrets/`, `amplify.local.json` and environment files out of version control. A source build with a different endpoint or publishable key needs a new export.

## Classic Amplify Hosting

[amplify.yml](amplify.yml) installs the lockfile, runs TypeScript and the test suite, then builds and checks the exported files. Use a static web host with the repository root as the app root and `out` as the sole artifact directory. Serve `404.html` with status 404 on a miss. A catch-all rewrite to the editor can hide a missing script. No server or API is required for the card editor.

[customHttp.yml](customHttp.yml) sets response headers for classic Amplify Hosting. **Amplify Gen 3 ignores this file**, and a static site there cannot set its own headers ([AWS guide](https://docs.aws.amazon.com/amplify/latest/userguide/custom-headers.html)). The rules in this file: only versioned Next.js assets get a year of immutable caching. Revalidate the HTML, page data, icons, manifest and `/sw.js`. The postbuild step generates a worker for the root of this site. It installs the editor and static assets together, tries the network first for editor navigations and leaves unknown routes and API calls alone. Close older tabs to finish a worker update. The [postbuild step](scripts/secure-export.mjs) adds a per-page Content Security Policy to the HTML. It hashes Next.js inline scripts and restricts connections to this origin and, when supplied, the branch Data API. Serve the generated HTML unchanged. Verify the actual HTTP headers after deployment.

A Hosting build alone leaves both PostgreSQL checks offline. For those checks, use the Gen 3 source workflow below. It uses the same install, build and output directory from [amplify.jsonc](amplify.jsonc) and supplies the backend. The public site runs on Gen 3 as a static export without a backend. On 31 December 2026 it sent `Cache-Control: public, max-age=3` to browsers for the page and `/sw.js`, plus `nosniff` and HSTS. The script policy travels inside each HTML file.

## Deploy on Amplify Gen 3

Use the [AWS agent guide](https://docs.aws.amazon.com/amplify/latest/userguide/deploy-with-ai-agents.html) and [deployment reference](https://docs.aws.amazon.com/cli/latest/reference/amplifygen3/deploy.html). This is a source deployment. The service installs from the lockfile, applies pending SQL before the website build, injects the branch’s public endpoint and key and publishes the static `out/` directory. An export built without those variables cannot offer the database checks.

1. Run `npm run check` and the container checks above. The committed Gen 3 configuration already names the app and requests a one-BCU maximum. Starting a new project over this directory could overwrite it.
2. For a cloud release, use an account in a region that supports the backend. Verify the intended identity, app name availability and [Basic plan](https://aws.amazon.com/amplify/pricing/) headroom. The first deployment can create an app and IAM roles. Basic costs USD 0 per month for Amplify. Exceeding a quota can pause delivery. Other AWS services can incur charges. Review [production access logging](https://docs.aws.amazon.com/amplify/latest/userguide/using-access-logs.html), including CloudWatch billing, before sending traffic.
3. Sign in privately with `aws login`, or `aws sso login` for IAM Identity Center. Confirm the account with `aws sts get-caller-identity` and check names with `aws amplifygen3 app list`. Stop if `heldlight` belongs to a different project. Choose a unique name in the configuration first.
4. Deploy preview when ready to create cloud resources.

```sh
aws amplifygen3 deploy --env preview
aws amplifygen3 migration list --env preview
aws amplifygen3 logs-config get --env preview
```

Open the **Visit** URL printed by the CLI without signing in. Confirm both migrations, the NOOR count, the US tear test, the pinned link on reload and SVG download. A successful build alone cannot establish access. Check that the page and its scripts load and the Data API answers.

5. Production has a separate database branch. Review the logging settings with `aws amplifygen3 logs-config get --env production` and verify cost controls first. Then, for an approved release, run the following.

```sh
aws amplifygen3 deploy --env production
aws amplifygen3 migration list --env production
aws amplifygen3 app get --app heldlight
```

Repeat the smoke checks at the production **Visit** URL. Keep the CLI’s console link private. A website rollback leaves applied SQL in place. Make changes in new, timestamped migrations and keep earlier RPCs compatible.

## Verification and limits

The regular suite runs the SQL migrations in embedded PostgreSQL 17 via PGlite, creating test roles in memory. It covers 1,024 comparisons against exhaustive subset search, 500 random boards with coupled islands and pins against an independent [frontier search](tests/frontier.ts), coupled stars, 36 glyphs, pin conflicts, SVG path geometry, the print size, reproducible templates, visitor permissions, database agreement and offline behavior. See [tests](tests/).

The 93 tests include the original 66, five for the tear test, 15 for the route comparison, cut preview and plotter file, five for the pinned export and offline reload, and two for the US twin-star shortcut and cache headers. All passed locally. The editor predicts connectivity on a 2 mm grid. Paper strength, cutter width and blade alignment still need a real trial. Keep the trim for last, even if your cutter groups the black strokes together.

To repeat the offline check, build with `npm run build` and serve `out` with `python3 -m http.server 8000 --bind 127.0.0.1 --directory out`. Open [the pinned design](http://127.0.0.1:8000/#v1.twins.US.m6) and wait for **Offline reload is ready.** under the export buttons. Stop the server, reload normally, and check that US still has eight squares. Download either SVG, change US to WE, and reload again. The name should now be WE and the address should end in `#v1.twins.WE.m6`. A forced reload can bypass the worker.

## AI disclosure and build evidence

AI coding assistants helped develop and review the solver, UI, integration, tests and documentation. The AWS Agent Toolkit installed `aws-amplify` v3 for Codex during development. Its Gen 3 guidance informed the new tear-test migration, visitor permissions and client check. The editor and original proof existed before that installation. The [build record](docs/toolkit-evidence.md) links the installation output, affected files and reproducible examples. The app uses deterministic algorithms and makes no AI inference calls.

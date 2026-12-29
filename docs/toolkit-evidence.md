# How the Amplify skill shaped the tear test

On 28 December 2026 the name editor, bridge solver, SVG writer, original sheet check and 66 tests already existed. The AWS Agent Toolkit then installed **aws-amplify v3 for Codex** in an isolated home. The agent read the installed skill directly and applied its Gen 3 migration, visitor access and grants instructions while building the tear test. This was a file-based invocation in the existing coding session. The isolated installation was temporary.

The [command record](toolkit-install.txt) includes the version query, install, installed listing, local migration creation, skill reference hashes and the resulting source hashes. The paths have been shortened, the installation line uses a plain hyphen and the version command is shown for clarity. The commands used no AWS account. The CLI created the timestamped file with a starter comment. The implementation followed in that file before any migration ran.

## What changed

1. The skill identified [amplify.jsonc](../amplify.jsonc) as a Gen 3 project. I kept the first migration intact. The CLI command below created [the second migration](../migrations/20261228110410_test_a_paper_bridge.sql).
2. The new function runs under the caller’s role with an empty search path and explicit execution grants. It calls the existing proof to reject a disconnected original, validates the selected square, removes only that square in memory and repeats the count. It preserves the existing table policies. It adds no table and stores no artwork.
3. The [editor](../app/tear.tsx) shows the cut location and detached paper locally. [The client](../lib/proof.ts) sends the intact masks and index to the visitor RPC only on request. It checks the returned position, dimensions, paper count, loose count and remaining restored area. Signed-out visitors need only the branch’s publishable key. No administrator identity enters the browser.
4. [Five new tests](../tests/tear.test.ts) cover the neck, the join, all restored cells of four designs, invalid input, role permissions and client disagreement. The [CLI smoke check](../scripts/check-local.mjs) exercises both functions.

```sh
aws amplifygen3 local migration create --description "test a paper bridge"
```

This is a record of how the file was created. Cloning the repository already gives you both migrations. Run them in order as described in the [README](../README.md).

## Reproduce the difference

Select the US sample and open **Tear test**. Choose column 40, row 3. The simulated cut detaches 31 paper squares. Choose column 43, row 10 and the right star alone drops out, 13 squares. Select **Pin this light and reroute** to leave that square open. The design now restores eight squares. The SVG still describes an intact sheet.

The local test run used embedded PostgreSQL 17.5. A browser and the smoke script also exercised both functions over a loopback HTTP adapter under the visitor role. The feature file digests in the command record describe commit `84f34df31639` (a public commit following the initial public commit `5371e33d57f6`). The editor files have since been revised, and the migrations, the client and the tear tests have not. This evidence covers the code and SQL. The official Gen 3 container, managed service and physical card stock require separate checks.

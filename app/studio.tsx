"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Card, CutGuide, type Finish, type View } from "./art";
import { Icon } from "./icons";
import {
  PITCH,
  SCENES,
  STAR_GAP,
  START,
  MAX_PINS,
  WORD,
  lettering,
  rename,
  switchScene,
  pattern,
  serialize,
  parseRecipe,
  type Recipe,
  type Scene,
} from "../lib/pattern";
import { cutMetrics, svgFile, type SvgExportMode } from "../lib/export";
import { analyzeBridges, repair, separateRepair } from "../lib/solver";
import type { Backend } from "../lib/proof";
import { TearTest } from "./tear";
import { Check } from "./check";

export const TWO_STARS: Recipe = { word: "US", scene: "twins", pins: [] };

const samples: { recipe: Recipe; note: string }[] = [
  { recipe: START, note: "A name that means light" },
  { recipe: TWO_STARS, note: "Two stars share a bridge" },
  { recipe: { word: "BOB", scene: "bloom", pins: [] }, note: "For a gardener’s birthday" },
];

export function OfflineStatus({ ready }: { ready: boolean }) {
  return (
    <p className={ready ? "hint center offline-status is-ready" : "hint center offline-status"}>
      {ready ? (
        <>
          <span className="offline-dot" aria-hidden="true" />
          Offline reload is ready.
        </>
      ) : (
        "Runs locally in your browser."
      )}
    </p>
  );
}

const finishes: { id: Finish; label: string }[] = [
  { id: "lamp", label: "Warm lamp" },
  { id: "daylight", label: "Daylight" },
  { id: "gold", label: "Gold backing" },
  { id: "coral", label: "Coral backing" },
];

export function Studio({ backend }: { backend: Backend | null }) {
  const [recipe, setRecipe] = useState<Recipe>(START);
  const [draft, setDraft] = useState(START.word);
  const [offlineReady, setOfflineReady] = useState(false);
  const [view, setView] = useState<View>("held");
  const [finish, setFinish] = useState<Finish>("lamp");
  const [showSeparate, setShowSeparate] = useState(false);
  const [plotterPreview, setPlotterPreview] = useState(false);
  const [rerouted, setRerouted] = useState<number | null>(null);
  const [notice, setNotice] = useState<{ text: string; link?: string } | null>(null);
  const help = useRef<HTMLDetailsElement>(null);
  const { word, scene, pins } = recipe;
  const source = useMemo(() => pattern(word, scene), [word, scene]);
  const result = useMemo(() => repair(source, pins), [source, pins]);
  const separate = useMemo(() => separateRepair(source, pins), [source, pins]);
  const bridgeStats = useMemo(
    () => (result.ok ? analyzeBridges(result.sheet, result.kept) : null),
    [result],
  );
  const metrics = useMemo(() => (result.ok ? cutMetrics(result.sheet) : null), [result]);
  const loose = result.before.islands.length;
  const valid = WORD.test(lettering(draft));
  const ready = valid && result.ok;
  const kept = result.ok ? result.kept : [];
  const steinerSavings =
    result.ok && separate.ok ? Math.max(0, separate.kept.length - kept.length) : 0;
  const lit = source.cut.reduce((a, b) => a + b, 0);
  const ratio = (((lit - kept.length) / lit) * 100).toFixed(1);
  const label = scene === "twins" ? "pieces" : loose === 1 ? "center" : "centers";
  const mode = result.ok ? view : "pins";
  const recipeKey = serialize(recipe);

  function show(next: Recipe, tab: View = "held") {
    setDraft(next.word);
    setRecipe(next);
    setView(tab);
    setShowSeparate(false);
    setRerouted(null);
    setNotice(null);
  }
  function open(tab: View) {
    setView(tab);
    if (tab !== "held") setShowSeparate(false);
    setNotice(null);
  }
  function change(next: Recipe, tab?: View) {
    show(next, tab);
    // Reloading the page or copying its address then gives the card on screen.
    window.history.replaceState(null, "", serialize(next));
  }
  useEffect(() => {
    function restore() {
      const hash = window.location.hash;
      const linked = hash ? parseRecipe(hash) : START;
      if (linked) show(linked);
      else setNotice({ text: "This link is incomplete. Choose a sample or type a name." });
    }
    restore();
    window.addEventListener("hashchange", restore);
    return () => window.removeEventListener("hashchange", restore);
  }, []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    const workers = navigator.serviceWorker;
    const update = () => setOfflineReady(workers.controller?.scriptURL === location.origin + "/sw.js");
    update();
    workers.addEventListener("controllerchange", update);
    // Storage may be disabled. The current tab can still edit and export.
    void workers.register("/sw.js", { updateViaCache: "none" }).catch(() => {});
    return () => workers.removeEventListener("controllerchange", update);
  }, []);

  function pin(next: number[], tab: View = "pins") {
    if (!valid) setNotice({ text: "Finish the name first. The card shows the last valid one." });
    else if (next.length > MAX_PINS) setNotice({ text: "Unpin a square before adding another." });
    else {
      change({ ...recipe, pins: next }, tab);
      return true;
    }
    return false;
  }
  /** Bring the editor into view with the keyboard on its open tab, or on a name to finish. */
  function goToEditor(top = ".workspace") {
    requestAnimationFrame(() => {
      document
        .querySelector<HTMLElement>('.tabs [aria-pressed="true"]:enabled, #word[aria-invalid="true"]')
        ?.focus({ preventScroll: true });
      document.querySelector(top)?.scrollIntoView();
    });
  }
  const toggle = (i: number, tab?: View) =>
    pin(pins.includes(i) ? pins.filter((p) => p !== i) : [...pins, i], tab);

  async function share() {
    const url = new URL(window.location.href);
    url.search = "";
    url.hash = serialize(recipe);
    try {
      await navigator.clipboard.writeText(url.href);
      setNotice({ text: "Design link copied. Anyone with the link can read the lettering." });
    } catch {
      setNotice({
        text: "Copy this link to share your lettering and bridge choices.",
        link: url.href,
      });
    }
  }
  function save(exportMode: SvgExportMode = "hand") {
    if (!ready) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(
      new Blob([svgFile(result, { mode: exportMode })], { type: "image/svg+xml" }),
    );
    const variant = pins.length ? `-pinned-${kept.length}` : "";
    const tool = exportMode === "plotter" ? "-plotter" : "";
    a.download = `heldlight-${word}-${scene}${variant}${tool}.svg`;
    a.click();
    // A phone may ask before it saves, so leave the file there for a while.
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  }

  return (
    <>
      {/* The address holds the design, so following the fragment would replace the card. */}
      <a
        className="skip"
        href="#workspace"
        onClick={(e) => {
          e.preventDefault();
          goToEditor();
        }}
      >
        Skip to card editor
      </a>
      <main>
        <header>
          <div className="brand">
            <span className="mark" aria-hidden="true">
              ✦
            </span>
            Heldlight
          </div>
          <nav>
            <button
              className="bare instructions"
              onClick={() => {
                if (help.current) {
                  help.current.open = true;
                  help.current.scrollIntoView();
                  help.current.querySelector("summary")?.focus();
                }
              }}
            >
              <Icon name="scissors" /> How to cut
            </button>
            <button className="outline share" onClick={share} disabled={!ready}>
              <Icon name="link" /> Copy design link
            </button>
          </nav>
        </header>
        <section className="intro">
          <div>
            <h1>
              A name in <em>paper and light.</em>
            </h1>
            <p>Cut a card from one sheet. Tiny paper bridges keep every letter center in place.</p>
          </div>
          <span className="meta size">168 × 108 mm &nbsp; / &nbsp; 1 sheet</span>
        </section>
        {/* Always in the page: a status region added together with its text is often not read out. */}
        <div role="status">
          {notice && (
            <div className="notice">
              {notice.text}
              {notice.link && (
                <input
                  aria-label="Design link"
                  readOnly
                  value={notice.link}
                  onFocus={(e) => e.target.select()}
                />
              )}
              <button className="bare" onClick={() => setNotice(null)}>
                Dismiss
              </button>
            </div>
          )}
        </div>
        <div id="workspace" className="workspace">
          <section className="preview" aria-label="Card preview">
            <div className="tabs" role="group" aria-label="Preview mode">
              {(
                [
                  ["held", "Lit card", "sun"],
                  ["lost", "Without bridges", "drop"],
                  ["tear", "Tear test", "tear"],
                  ["guide", "Cut guide", "scissors"],
                  ["pins", "Move bridges", "move"],
                ] as const
              ).map(([tab, text, icon]) => (
                <button
                  key={tab}
                  aria-pressed={mode === tab}
                  disabled={!valid || (!result.ok && tab !== "pins")}
                  onClick={() => open(tab)}
                >
                  <Icon name={icon} size={16} />
                  {text}
                </button>
              ))}
            </div>
            {mode === "tear" && result.ok ? (
              <TearTest
                key={"tear-" + recipeKey}
                source={source}
                result={result}
                pins={pins}
                backend={backend}
                reroute={(cell) => {
                  if (!pin([...pins, cell])) return;
                  setRerouted(cell);
                  goToEditor();
                }}
              />
            ) : (
              <Card
                word={word}
                scene={scene}
                view={mode}
                source={source}
                result={result}
                pins={pins}
                toggle={toggle}
                finish={finish}
                compareSeparate={showSeparate && separate.ok ? separate.sheet : null}
                plotter={plotterPreview}
                start={rerouted}
              />
            )}
            <div className="caption">
              <div aria-live="polite">
                {mode === "held" && (
                  <>
                    <strong>
                      {showSeparate && steinerSavings > 0
                        ? `These separate shortest paths use ${separate.ok ? separate.kept.length : kept.length} squares.`
                        : loose
                          ? `${loose} ${label} held in place.`
                          : "Already one piece."}
                    </strong>{" "}
                    {showSeparate && steinerSavings > 0
                      ? `They are marked in orange. The shared Steiner route needs only ${kept.length} and keeps ${steinerSavings * PITCH * PITCH} mm² more light. Your file uses the shared route.`
                      : steinerSavings > 0
                        ? `Hung on separate paths they use ${separate.ok ? separate.kept.length : 0} squares. One shared Steiner route needs ${kept.length} and saves ${steinerSavings * PITCH * PITCH} mm² of light.`
                        : loose
                          ? "Try “Without bridges” or “Tear test” to inspect how each bridge holds."
                          : "No bridges needed for this design."}
                  </>
                )}
                {mode === "lost" && (
                  <>
                    <strong>{loose ? `${loose} ${label} would fall out.` : "No loose centers."}</strong>{" "}
                    {loose ? "The amber patches show the missing paper." : "Try BOB to see the difference."}
                  </>
                )}
                {mode === "guide" &&
                  (plotterPreview
                    ? "Plotter preview. Set your cutter to run the black openings first and the red border last."
                    : "Cut along the black lines from the inside out. Trim the outer edge last.")}
                {mode === "pins" &&
                  "Tap a square to keep it lit or release it. With a keyboard, use arrow keys and Space."}
              </div>
              {mode === "held" && (
                <div className="preview-controls">
                  <div className="finish-bar" role="group" aria-label="Preview lighting or backing">
                    <span className="meta">Preview</span>
                    {finishes.map((item) => (
                      <button
                        key={item.id}
                        className="chip"
                        aria-pressed={finish === item.id}
                        onClick={() => setFinish(item.id)}
                      >
                        {item.label}
                      </button>
                    ))}
                  </div>
                  {steinerSavings > 0 ? (
                    <button
                      className="chip accent-chip"
                      onClick={() => setShowSeparate((v) => !v)}
                    >
                      {showSeparate
                        ? `Back to shared Steiner (${kept.length})`
                        : `Compare separate paths (${separate.ok ? separate.kept.length : 0})`}
                    </button>
                  ) : (
                    scene !== "twins" && (
                      <button
                        className="chip accent-chip"
                        title="Open the US twin-star card (10 separate squares vs. 6 shared)"
                        onClick={() => change(TWO_STARS)}
                      >
                        Try the two stars
                      </button>
                    )
                  )}
                  {scene === "twins" && (
                    <button
                      className="chip"
                      disabled={!valid}
                      aria-pressed={pins.includes(STAR_GAP)}
                      onClick={() => toggle(STAR_GAP, "held")}
                    >
                      Keep light between the stars
                    </button>
                  )}
                </div>
              )}
              {mode === "held" && (finish === "gold" || finish === "coral") && (
                <p className="hint finish-note">
                  Previewing one cut dark cardstock sheet placed over a contrasting unprinted backing sheet.
                </p>
              )}
              {mode === "guide" && (
                <div className="preview-controls">
                  <button
                    className="chip"
                    aria-pressed={!plotterPreview}
                    onClick={() => setPlotterPreview(false)}
                  >
                    Hand-cut monochrome
                  </button>
                  <button
                    className="chip"
                    aria-pressed={plotterPreview}
                    onClick={() => setPlotterPreview(true)}
                  >
                    Plotter 2-layer (black / red)
                  </button>
                </div>
              )}
              {mode === "pins" && (
                <div className="tools">
                  <button
                    className="bare"
                    aria-disabled={!pins.length}
                    onClick={() => pin(pins.slice(0, -1))}
                  >
                    <Icon name="undo" size={15} />
                    Remove last pin
                  </button>
                  <button className="bare" aria-disabled={!pins.length} onClick={() => pin([])}>
                    Clear pins ({pins.length})
                  </button>
                </div>
              )}
            </div>
          </section>
          <aside>
            <div className="labelrow">
              <label htmlFor="word">Name or date</label>
              <small>{lettering(draft).length} / 6</small>
            </div>
            <input
              id="word"
              type="text"
              value={draft}
              spellCheck={false}
              autoComplete="off"
              autoCorrect="off"
              autoCapitalize="characters"
              aria-describedby="letters"
              aria-invalid={!valid}
              // Rewriting the typed text would move the caret, so capitals are only shown. Text
              // that has none of its own stays as it is: ß must not look like an accepted SS.
              style={{ textTransform: /[^ -~]/.test(draft) ? "none" : "uppercase" }}
              onFocus={(e) => e.target.select()}
              onChange={(e) => {
                const next = lettering(e.target.value);
                if (WORD.test(next) && next !== word) change(rename(recipe, next), mode);
                else setNotice(null);
                setDraft(e.target.value);
              }}
            />
            <p id="letters" aria-live="polite" className={valid ? "hint" : "error"}>
              {valid
                ? "Use 1–6 letters (A–Z) or numbers."
                : "Enter 1–6 letters A–Z or digits. Showing the last valid card."}
            </p>
            <fieldset>
              <legend>Scenery</legend>
              <div className="scenes">
                {(Object.keys(SCENES) as Scene[]).map((key) => (
                  <button
                    key={key}
                    aria-pressed={scene === key}
                    disabled={!valid}
                    onClick={() => change(switchScene(recipe, key), mode)}
                  >
                    <Icon name={key} size={27} />
                    {SCENES[key]}
                  </button>
                ))}
              </div>
            </fieldset>
            <div className="proof">
              {result.ok ? (
                <>
                  <div className="status">
                    <span>
                      <Icon name="check" size={16} />
                    </span>
                    One connected sheet
                  </div>
                  <dl>
                    <div>
                      <dt>{scene === "twins" ? "Loose pieces" : "Loose centers"}</dt>
                      <dd>
                        {loose} <Icon name="arrow" size={15} /> <span className="sr">to</span> 0
                      </dd>
                    </div>
                    <div>
                      <dt>Paper squares restored</dt>
                      <dd>{kept.length}</dd>
                    </div>
                    {steinerSavings > 0 && separate.ok && (
                      <div className="savings-row">
                        <dt>Steiner route savings</dt>
                        <dd>
                          {separate.kept.length} <Icon name="arrow" size={15} />{" "}
                          <span className="sr">to</span> {kept.length} (−{steinerSavings})
                        </dd>
                      </div>
                    )}
                    <div>
                      <dt>Original light area kept</dt>
                      <dd>{ratio}%</dd>
                    </div>
                    {metrics && (
                      <div>
                        <dt>Cut paths &amp; perimeter</dt>
                        <dd>
                          {metrics.openingLoops} loops · {metrics.totalCutLengthMm.toLocaleString("en-US")} mm
                        </dd>
                      </div>
                    )}
                    {bridgeStats && bridgeStats.maxDetachedSquares > 0 && (
                      <div>
                        <dt>Worst single bridge cut</dt>
                        <dd>
                          drops {bridgeStats.maxDetachedSquares} sq ({bridgeStats.maxDetachedSquares * PITCH * PITCH} mm²)
                        </dd>
                      </div>
                    )}
                  </dl>
                </>
              ) : (
                <p role="alert" className="error">
                  {result.reason === "protected"
                    ? "These pins leave a piece with no way to the edge. Release a pin to reconnect it."
                    : "This design has too many linked pieces. Try another name or scenery."}
                </p>
              )}
            </div>
            <div className="actions">
              <button className="primary" onClick={() => save("hand")} disabled={!ready}>
                <Icon name="download" />
                Download SVG
              </button>
              <button className="outline" onClick={() => window.print()} disabled={!ready}>
                <Icon name="print" />
                Print
              </button>
            </div>
            <button
              className="outline plotter-btn"
              onClick={() => save("plotter")}
              disabled={!ready}
            >
              <Icon name="layers" size={16} />
              Download plotter SVG (black openings / red trim)
            </button>
            <p className="hint center">Actual size · 2 mm grid · A4 or US Letter</p>
            <OfflineStatus ready={offlineReady} />
          </aside>
        </div>
        <section className="samples">
          <h2>Try another card</h2>
          <div className="choices">
            {samples.map(({ recipe: pick, note }) => (
              <button
                key={pick.word}
                onClick={() => {
                  change(pick);
                  goToEditor(".intro");
                }}
              >
                <Icon name={pick.scene} size={25} />
                <span>
                  <strong>{pick.word}</strong>
                  <small>{note}</small>
                </span>
                <Icon name="arrow" />
              </button>
            ))}
          </div>
        </section>
        <details ref={help}>
          <summary>How to cut your card</summary>
          <div className="explain">
            <div>
              <h3>From the print to the window</h3>
              <ol>
                <li>
                  Print at actual size on a practice sheet. Disable “fit to page” and check the 50 mm
                  ruler.
                </li>
                <li>
                  Tape the print over your card paper on a cutting mat and cut through both, so the card
                  shows no printed lines. Cut the inner shapes first, leaving the thin paper bridges
                  intact. Trim the rectangle last.
                </li>
                <li>
                  Lift the card slowly and hold it up to a window, or place it over a contrasting
                  backing sheet. Test your material on scrap first. Grid connectivity alone cannot
                  measure paper stiffness or blade tear resistance.
                </li>
              </ol>
              {ready && kept.length > 0 && (
                <button
                  className="outline"
                  onClick={() => {
                    open("tear");
                    goToEditor();
                  }}
                >
                  <Icon name="tear" size={16} />
                  Open interactive tear simulator
                </button>
              )}
            </div>
            {result.ok && (
              <Check
                key={"check-" + recipeKey}
                offlineReady={offlineReady}
                backend={backend}
                source={source}
                held={result.sheet}
                pins={pins}
                kept={kept}
              />
            )}
          </div>
        </details>
        <footer>
          <span>Heldlight · Paper-cut studio</span>
          <span>Design links carry the lettering. No account required.</span>
        </footer>
      </main>
      <div className="print-only">
        {ready ? (
          <>
            <div className="print-title">Heldlight / {word}</div>
            <p>
              {SCENES[scene]} · 168 × 108 mm · {kept.length} {kept.length === 1 ? "square" : "squares"} restored
            </p>
            <p className="print-recipe">{recipeKey}</p>
            <p>Cut the openings first. Trim the border last.</p>
            <CutGuide sheet={result.sheet} />
            <div className="ruler" />
            50 mm · Check scale before cutting.
          </>
        ) : (
          <p>Resolve the lettering or bridge choices before printing.</p>
        )}
      </div>
    </>
  );
}

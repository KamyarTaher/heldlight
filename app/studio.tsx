"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Card, CutGuide, type View } from "./art";
import { Icon } from "./icons";
import {
  SCENES,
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
import { svgFile } from "../lib/export";
import { repair } from "../lib/solver";
import type { Backend } from "../lib/proof";
import { TearTest } from "./tear";
import { Check } from "./check";

const samples: { recipe: Recipe; note: string }[] = [
  { recipe: START, note: "A name that means light" },
  { recipe: { word: "US", scene: "twins", pins: [] }, note: "Two stars share a bridge" },
  { recipe: { word: "BOB", scene: "bloom", pins: [] }, note: "For a gardener’s birthday" },
];

export function Studio({ backend }: { backend: Backend | null }) {
  const [recipe, setRecipe] = useState<Recipe>(START);
  const [draft, setDraft] = useState(START.word);
  const [view, setView] = useState<View>("held");
  const [notice, setNotice] = useState<{ text: string; link?: string } | null>(null);
  const help = useRef<HTMLDetailsElement>(null);
  const { word, scene, pins } = recipe;
  const source = useMemo(() => pattern(word, scene), [word, scene]);
  const result = useMemo(() => repair(source, pins), [source, pins]);
  const loose = result.before.islands.length;
  const valid = WORD.test(lettering(draft));
  const ready = valid && result.ok;
  const kept = result.ok ? result.kept : [];
  const lit = source.cut.reduce((a, b) => a + b, 0);
  const ratio = (((lit - kept.length) / lit) * 100).toFixed(1);
  const label = scene === "twins" ? "pieces" : loose === 1 ? "center" : "centers";
  const mode = result.ok ? view : "pins";

  function show(next: Recipe, tab: View = "held") {
    setDraft(next.word);
    setRecipe(next);
    setView(tab);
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

  function pin(next: number[]) {
    if (!valid) setNotice({ text: "Finish the name first. The card shows the last valid one." });
    else if (next.length > MAX_PINS) setNotice({ text: "Unpin a square before adding another." });
    else change({ ...recipe, pins: next }, "pins");
  }
  const toggle = (i: number) =>
    pin(pins.includes(i) ? pins.filter((p) => p !== i) : [...pins, i]);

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
  function save() {
    if (!ready) return;
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([svgFile(result)], { type: "image/svg+xml" }));
    a.download = `heldlight-${word}-${scene}.svg`;
    a.click();
    // A phone may ask before it saves, so leave the file there for a while.
    setTimeout(() => URL.revokeObjectURL(a.href), 60_000);
  }

  return (
    <>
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
        <div className="workspace">
          <section className="preview" aria-label="Card preview">
            <Card
              word={word}
              scene={scene}
              view={mode}
              source={source}
              result={result}
              pins={pins}
              toggle={toggle}
            />
            <div className="tabs" role="group" aria-label="Preview mode">
              {(
                [
                  ["held", "Lit card", "sun"],
                  ["lost", "Without bridges", "drop"],
                  ["guide", "Cut guide", "scissors"],
                  ["pins", "Move bridges", "move"],
                ] as const
              ).map(([tab, text, icon]) => (
                <button
                  key={tab}
                  aria-pressed={mode === tab}
                  disabled={!valid || (!result.ok && tab !== "pins")}
                  onClick={() => {
                    setView(tab);
                    setNotice(null);
                  }}
                >
                  <Icon name={icon} size={16} />
                  {text}
                </button>
              ))}
            </div>
            <div className="caption">
              <div aria-live="polite">
                {mode === "held" && (
                  <>
                    <strong>{loose ? `${loose} ${label} held in place.` : "Already one piece."}</strong>{" "}
                    {scene === "twins" && word === "US" && !pins.length
                      ? "Separate bridges take 10 squares. Sharing one takes 6."
                      : loose
                        ? "Try “Without bridges” to see what would fall out."
                        : "No bridges needed for this design."}
                  </>
                )}
                {mode === "lost" && (
                  <>
                    <strong>{loose ? `${loose} ${label} would fall out.` : "No loose centers."}</strong>{" "}
                    {loose ? "The amber patches show the missing paper." : "Try BOB to see the difference."}
                  </>
                )}
                {mode === "guide" && "Cut along the black lines from the inside out. Trim the outer edge last."}
                {mode === "pins" &&
                  "Tap a square to keep it lit or release it. With a keyboard, use arrow keys and Space."}
              </div>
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
                        {loose} <Icon name="arrow" size={15} /> 0
                      </dd>
                    </div>
                    <div>
                      <dt>Paper squares restored</dt>
                      <dd>{kept.length}</dd>
                    </div>
                    <div>
                      <dt>Original light area kept</dt>
                      <dd>{ratio}%</dd>
                    </div>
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
              <button className="primary" onClick={save} disabled={!ready}>
                <Icon name="download" />
                Download SVG
              </button>
              <button className="outline" onClick={() => window.print()} disabled={!ready}>
                <Icon name="print" />
                Print
              </button>
            </div>
            <p className="hint center">Actual size · 2 mm grid · A4 or US Letter</p>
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
                  document.querySelector(".intro")?.scrollIntoView();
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
                  Lift the card slowly and hold it up to a window. Test your material first. A connected
                  pattern can still tear.
                </li>
              </ol>
            </div>
            {result.ok && (
              <Check
                key={serialize(recipe)}
                backend={backend}
                source={source}
                held={result.sheet}
                pins={pins}
              />
            )}
            {ready && result.ok && kept.length > 0 && (
              <TearTest
                key={serialize(recipe)}
                source={source}
                result={result}
                pins={pins}
                backend={backend}
                reroute={(cell) => {
                  pin([...pins, cell]);
                  requestAnimationFrame(() => {
                    const active = document.querySelector<HTMLButtonElement>('.tabs [aria-pressed="true"]');
                    active?.focus({ preventScroll: true });
                    document.querySelector(".workspace")?.scrollIntoView();
                  });
                }}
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
            <h1>Heldlight / {word}</h1>
            <p>{SCENES[scene]} · 168 × 108 mm · Cut the openings first. Trim the border last.</p>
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

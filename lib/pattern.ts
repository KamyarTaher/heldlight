import type { Sheet } from "./solver";

// Original 5 × 7 cut alphabet. Each number is one row, most significant bit first.
// Adjacent strokes overlap along an edge so that enclosed spaces really detach.
const letters: Record<string, number[]> = {
  A: [14, 27, 17, 31, 17, 17, 17],
  B: [30, 19, 19, 30, 19, 19, 30],
  C: [14, 27, 16, 16, 16, 27, 14],
  D: [30, 19, 17, 17, 17, 19, 30],
  E: [31, 16, 16, 30, 16, 16, 31],
  F: [31, 16, 16, 30, 16, 16, 16],
  G: [14, 27, 16, 23, 17, 27, 14],
  H: [17, 17, 17, 31, 17, 17, 17],
  I: [31, 4, 4, 4, 4, 4, 31],
  J: [31, 1, 1, 1, 17, 27, 14],
  K: [17, 19, 22, 28, 22, 19, 17],
  L: [16, 16, 16, 16, 16, 16, 31],
  M: [17, 27, 31, 21, 17, 17, 17],
  N: [17, 25, 29, 21, 23, 19, 17],
  O: [14, 27, 17, 17, 17, 27, 14],
  P: [30, 19, 17, 19, 30, 16, 16],
  Q: [14, 27, 17, 17, 21, 30, 15],
  R: [30, 19, 19, 30, 22, 19, 17],
  S: [15, 24, 16, 31, 1, 3, 30],
  T: [31, 4, 4, 4, 4, 4, 4],
  U: [17, 17, 17, 17, 17, 27, 14],
  V: [17, 17, 17, 27, 10, 14, 4],
  W: [17, 17, 17, 21, 31, 27, 17],
  X: [17, 27, 14, 4, 14, 27, 17],
  Y: [17, 17, 27, 14, 4, 4, 4],
  Z: [31, 3, 6, 12, 24, 16, 31],
  "0": [31, 17, 17, 17, 17, 17, 31],
  "1": [4, 12, 4, 4, 4, 4, 31],
  "2": [30, 3, 1, 31, 16, 16, 31],
  "3": [30, 3, 3, 14, 3, 3, 30],
  "4": [17, 17, 17, 31, 1, 1, 1],
  "5": [31, 16, 16, 30, 3, 3, 30],
  "6": [15, 24, 16, 30, 19, 19, 30],
  "7": [31, 3, 2, 6, 4, 4, 4],
  "8": [14, 27, 27, 14, 27, 27, 14],
  "9": [14, 27, 27, 15, 1, 3, 30],
};

export const WIDTH = 84;
export const HEIGHT = 54;
export const PITCH = 2; // millimetres
export const SCENES = {
  ridge: "Alpine night",
  coast: "Low tide",
  twins: "Twin stars",
  bloom: "Wildflower",
};
export type Scene = keyof typeof SCENES;
export type Recipe = { word: string; scene: Scene; pins: number[] };
export const START: Recipe = { word: "NOOR", scene: "ridge", pins: [] };
export const MAX_PINS = 64;
export const WORD = /^[A-Z0-9]{1,6}$/;
/** What a typed text asks for: no spaces around it, a to z raised to capitals. A full
 * toUpperCase() would turn ß into SS and ı into I without asking. */
export const lettering = (text: string) => text.trim().replace(/[a-z]/g, (c) => c.toUpperCase());

export type Box = { x: number; y: number; w: number; h: number };
/** The opening around the twin stars, the only scenery whose light can be pinned. */
export const SKY: Box = { x: 29, y: 2, w: 27, h: 15 };
// The 2 mm opening between the tips, column 43 and row 10 on the card.
export const STAR_GAP = 9 * WIDTH + 42;
export const letterBox = (word: string, index: number): Box => ({
  x: Math.floor((WIDTH - (word.length * 13 - 3)) / 2) + index * 13,
  y: 20,
  w: 10,
  h: 14,
});
export const inside = ({ x, y, w, h }: Box, i: number) =>
  i % WIDTH >= x && i % WIDTH < x + w && i >= y * WIDTH && i < (y + h) * WIDTH;

export function pattern(word: string, scene: Scene): Sheet {
  if (!WORD.test(word) || !Object.hasOwn(SCENES, scene)) throw new Error("Unknown pattern");
  const cut = new Uint8Array(WIDTH * HEIGHT);
  function rect(x: number, y: number, w = 1, h = 1) {
    for (let dy = 0; dy < h; dy++) cut.fill(1, (y + dy) * WIDTH + x, (y + dy) * WIDTH + x + w);
  }
  function star(x: number, y: number, r = 1) {
    rect(x - r, y, 2 * r + 1);
    rect(x, y - r, 1, 2 * r + 1);
    if (r > 1) rect(x - 1, y - 1, 3, 3);
  }
  function pine(x: number, y: number, size: number) {
    rect(x, y, 1, size + 2);
    for (let r = 1; r <= size; r++) {
      const half = Math.ceil(r / 2) - (r % 3 === 0 ? 1 : 0);
      rect(x - half, y + r, 2 * half + 1);
    }
  }
  if (scene === "ridge") {
    // High crescent, a saddle and a dark lake between two stands of fir.
    [5, 4, 3, 3, 4, 6, 5].forEach((w, i) => rect(15 + [2, 1, 0, 0, 0, 1, 2][i]!, 4 + i, w));
    star(7, 13);
    star(26, 5);
    star(61, 7, 2);
    star(73, 12);
    rect(10, 5);
    rect(23, 11);
    rect(35, 4);
    rect(51, 5);
    rect(67, 13);
    rect(70, 4);
    rect(78, 7);
    const ridge = [
      [25, 15],
      [31, 9],
      [35, 12],
      [43, 4],
      [51, 12],
      [55, 9],
      [61, 15],
    ] as const;
    for (let k = 1; k < ridge.length; k++) {
      const [ax, ay] = ridge[k - 1]!,
        [bx, by] = ridge[k]!;
      for (let x = ax; x <= bx; x++) {
        const y = ay + Math.round(((by - ay) * (x - ax)) / (bx - ax));
        const snow = x >= 40 && x <= 46 ? 9 - y + Number(x % 2 === 0) : 2;
        rect(x, y, 1, snow);
      }
    }
    for (const [x, y, h] of [
      [6, 42, 5],
      [15, 37, 9],
      [24, 41, 6],
      [60, 41, 6],
      [69, 37, 9],
      [78, 42, 5],
    ] as const)
      pine(x, y, h);
    rect(32, 39, 20);
    rect(28, 42, 12);
    rect(43, 42, 13);
    rect(35, 45, 14);
    rect(39, 48, 6);
  } else if (scene === "coast") {
    for (let i = 0; i < 7; i++) {
      const r = Math.round(Math.sqrt(49 - (i - 6) ** 2));
      rect(42 - r, i + 6, 2 * r + 1);
    }
    rect(30, 15, 25);
    rect(42, 2, 1, 2);
    for (const sign of [-1, 1]) {
      rect(42 + sign * 12, 10, 3);
      rect(42 + sign * 9, 5, 2);
      for (const cx of [12, 22]) {
        const x = sign === 1 ? cx : 83 - cx;
        const y = cx === 12 ? 7 : 13;
        rect(x - 3, y, 3);
        rect(x + 1, y, 3);
        rect(x - 1, y + 1, 3);
      }
    }
    for (let y = 39; y < 50; y += 5) {
      for (let x = 6; x < 78; x += 12) {
        rect(x, y, 5);
        rect(x + 4, y + 1, 3);
        rect(x + 6, y + 2, 5);
      }
    }
  } else if (scene === "twins") {
    // Two dark stars inside one luminous opening. The cheaper solution
    // links them to one another and then to the surrounding sheet.
    for (let y = 2; y <= 16; y++) {
      const r = Math.round(13 * Math.sqrt(1 - ((y - 9) / 7.5) ** 2));
      rect(42 - r, y, 2 * r + 1);
    }
    for (const x of [39, 45]) {
      for (let dy = -2; dy <= 2; dy++) {
        const i = (9 + dy) * WIDTH + x,
          r = 2 - Math.abs(dy);
        cut.fill(0, i - r, i + r + 1);
      }
    }
    for (const x of [10, 74]) {
      star(x, 9, 2);
      star(x === 10 ? 23 : 61, 13);
      star(x === 10 ? 18 : 66, 5);
    }
    for (const x of [12, 31, 53, 72]) star(x, 44, 2);
    for (const x of [21, 42, 63]) star(x, 40);
    rect(39, 48, 7);
    rect(19, 48, 5);
    rect(61, 48, 5);
  } else {
    for (const start of [0, 34]) {
      for (let x = 10; x <= 74; x += 16) {
        const y = start + (x % 32 === 10 ? 7 : 10);
        star(x, y, 2);
        rect(x, y + 3, 1, 14 + start - y);
        rect(x - 3, y + 4, 3, 2);
        rect(x - 3, y + 3, 2);
        rect(x + 1, y + 4, 3, 2);
        rect(x + 2, y + 3, 2);
      }
      for (let x = 18; x < 74; x += 16) star(x, start + 6);
    }
  }
  const left = letterBox(word, 0).x;
  if (left >= 12) {
    star(Math.floor(left / 2), 26, 2);
    star(WIDTH - Math.floor(left / 2) - 1, 26, 2);
  }
  [...word].forEach((char, i) => {
    const { x, y } = letterBox(word, i);
    letters[char]!.forEach((bits, row) => {
      for (let col = 0; col < 5; col++) {
        if (bits & (16 >> col)) rect(x + 2 * col, y + 2 * row, 2, 2);
      }
    });
  });
  return { width: WIDTH, height: HEIGHT, cut };
}

export function isEditable(i: number, sheet: Sheet, word: string, scene: Scene) {
  if (sheet.cut[i] !== 1) return false;
  if (scene === "twins" && inside(SKY, i)) return true;
  return [...word].some((_, index) => inside(letterBox(word, index), i));
}

export function switchScene(recipe: Recipe, scene: Scene): Recipe {
  const next = pattern(recipe.word, scene);
  // Letter positions survive scene changes. Locks in the twin-star sky do not.
  const pins = recipe.pins.filter((i) => isEditable(i, next, recipe.word, scene));
  return { ...recipe, scene, pins };
}

export function rename(recipe: Recipe, word: string): Recipe {
  // Locks in the twin-star sky survive a new name. Locks in the old letters do not.
  return { ...recipe, word, pins: recipe.pins.filter((i) => inside(SKY, i)) };
}

export function serialize(recipe: Recipe): string {
  const pins = [...new Set(recipe.pins)].sort((a, b) => a - b);
  const sheet = pattern(recipe.word, recipe.scene);
  if (pins.length > MAX_PINS || pins.some((i) => !isEditable(i, sheet, recipe.word, recipe.scene)))
    throw new Error("Invalid pins");
  return ["#v1", recipe.scene, recipe.word, ...pins.map((i) => i.toString(36))].join(".");
}

export function parseRecipe(hash: string): Recipe | null {
  if (hash.length > 300) return null;
  const [version, scene, word, ...pins] = hash.split(".");
  if (version !== "#v1" || !scene || !Object.hasOwn(SCENES, scene) || !word || !WORD.test(word))
    return null;
  const parsed = { scene: scene as Scene, word, pins: pins.map((p) => parseInt(p, 36)) };
  // Require canonical form to reject trailing junk, duplicate pins and overly long payloads.
  try {
    return serialize(parsed) === hash ? parsed : null;
  } catch {
    return null;
  }
}

/** The fixed top of the PDF sheet: banner, identity, attributes, combat numbers, table trackers, skills. */
import { ATTRIBUTE_SHORT, signed } from "./attributes.ts";
import { type Canvas, COLORS, PAGE } from "./pdf-canvas.ts";
import { formatMetres, RANK_NAMES, type Sheet } from "./sheet.ts";

export const LEFT = PAGE.margin;
export const RIGHT = PAGE.width - PAGE.margin;
export const WIDTH = RIGHT - LEFT;

const SHIELD = "M0 5 Q16 8 32 0 Q48 8 64 5 L64 30 Q62 52 32 64 Q2 52 0 30 Z";
const HEART = "M35 62 C12 46 0 34 0 18 C0 6 9 0 17 0 C25 0 32 5 35 12 C38 5 45 0 53 0 C61 0 70 6 70 18 C70 34 58 46 35 62 Z";

/** Double border with a diamond in each corner. */
export function frame(c: Canvas) {
  const edge = 16;
  const w = PAGE.width - edge * 2;
  const h = PAGE.height - edge * 2;
  c.shape(`M0 0 H${w} V${h} H0 Z`, edge, edge, { stroke: COLORS.accent, thickness: 1.2 });
  c.shape(`M0 0 H${w - 7} V${h - 7} H0 Z`, edge + 3.5, edge + 3.5, { stroke: COLORS.gold, thickness: 0.6 });
  for (const x of [edge, edge + w]) for (const y of [edge, edge + h]) c.diamond(x, y, 6, { fill: COLORS.white, stroke: COLORS.accent });
}

export function banner(c: Canvas, s: Sheet) {
  c.plaque(LEFT, 30, WIDTH, 50, { fill: COLORS.accent, stroke: COLORS.gold }, 7);
  const line = s.concept || [s.ancestry, s.className].filter(Boolean).join(" · ");
  c.text(s.name || "Personnage sans nom", LEFT + 16, line ? 57 : 63, { size: 25, font: "title", color: COLORS.white, maxWidth: WIDTH - 110 });
  if (line) c.text(line, LEFT + 17, 71, { size: 9, color: COLORS.paper, maxWidth: WIDTH - 110 });
  c.diamond(RIGHT - 42, 55, 34, { fill: COLORS.paper, stroke: COLORS.gold, thickness: 1.6 });
  c.text("NIVEAU", RIGHT - 42, 45, { size: 6, font: "bold", align: "center", color: COLORS.accent });
  c.text(String(s.level), RIGHT - 42, 66, { size: 23, font: "title", align: "center", color: COLORS.accent });
}

export function identity(c: Canvas, s: Sheet, top: number) {
  const fields: [string, string | undefined][] = [
    ["Ascendance", s.ancestry],
    ["Héritage", s.heritage],
    ["Historique", s.background],
    ["Classe", s.className],
    ["Divinité", s.deity],
    ["Taille", s.size],
    ["Sens", s.senses],
    ["Joueur ou joueuse", s.player],
  ];
  const cell = (WIDTH + 10) / 4;
  fields.forEach(([label, value], i) => {
    const x = LEFT + (i % 4) * cell;
    const y = top + Math.floor(i / 4) * 25;
    c.text(label, x, y, { size: 7, color: COLORS.muted });
    c.text(value ?? "", x, y + 11.5, { size: 11, font: "title", maxWidth: cell - 10 });
    c.line(x, y + 15, x + cell - 10, COLORS.gold, 0.5);
  });
}

export function attributes(c: Canvas, s: Sheet, top: number) {
  const gap = 8;
  const w = (WIDTH - gap * (s.attributes.length - 1)) / s.attributes.length;
  s.attributes.forEach((a, i) => {
    const x = LEFT + i * (w + gap);
    // The key attribute stands out by its colours, and says so.
    c.plaque(x, top, w, 46, { fill: a.key ? COLORS.accent : COLORS.paper, stroke: COLORS.gold });
    c.text(a.name, x + w / 2, top + 11, { size: 8, font: "bold", align: "center", color: a.key ? COLORS.paper : COLORS.accent, maxWidth: w - 8 });
    c.text(signed(a.mod), x + w / 2, top + (a.key ? 32 : 35), { size: 23, font: "title", align: "center", color: a.key ? COLORS.white : COLORS.ink });
    if (a.key) c.text("attribut essentiel", x + w / 2, top + 41, { size: 6.5, align: "center", color: COLORS.paper });
  });
}

/** Hit points in a heart, armor class in a shield, then the other numbers. */
export function combat(c: Canvas, s: Sheet, top: number) {
  const others: { label: string; value: string; note?: string }[] = [
    { label: "Vitesse", value: s.speed === null ? "" : formatMetres(s.speed) },
    ...(s.classDc === null ? [] : [{ label: "DD de classe", value: String(s.classDc) }]),
    ...(s.spellDc === null ? [] : [{ label: "DD des sorts", value: String(s.spellDc), note: s.spellAttack === null ? undefined : `attaque ${signed(s.spellAttack)}` }]),
  ];
  c.shape(HEART, LEFT, top, { fill: COLORS.paper, stroke: COLORS.accent, thickness: 1.4 });
  c.text("PV max", LEFT + 35, top + 22, { size: 7, font: "bold", align: "center", color: COLORS.accent });
  c.text(s.hp === null ? "" : String(s.hp), LEFT + 35, top + 42, { size: 22, font: "title", align: "center" });

  const shield = LEFT + 84;
  c.shape(SHIELD, shield, top - 1, { fill: COLORS.paper, stroke: COLORS.accent, thickness: 1.4 });
  c.text("CA", shield + 32, top + 17, { size: 7, font: "bold", align: "center", color: COLORS.accent });
  c.text(String(s.ac), shield + 32, top + 39, { size: 22, font: "title", align: "center" });

  const start = shield + 78;
  const gap = 8;
  const rowWidth = RIGHT - start;
  const w = (rowWidth - gap * (others.length - 1)) / others.length;
  others.forEach((o, i) => {
    const x = start + i * (w + gap);
    c.plaque(x, top, w, 30, { fill: COLORS.paper, stroke: COLORS.gold }, 4);
    c.text(o.label, x + 8, top + (o.note ? 13 : 18), { size: 8, font: "bold", color: COLORS.accent });
    if (o.note) c.text(o.note, x + 8, top + 23, { size: 7, color: COLORS.muted });
    c.text(o.value, x + w - 8, top + 21, { size: 17, font: "title", align: "right" });
  });

  const rated = [...(s.perception ? [s.perception] : []), ...s.saves];
  const rw = (rowWidth - gap * (rated.length - 1)) / rated.length;
  rated.forEach((r, i) => {
    const x = start + i * (rw + gap);
    c.plaque(x, top + 36, rw, 28, { fill: COLORS.white, stroke: COLORS.gold }, 4);
    c.text(r.name, x + 7, top + 48, { size: 8, font: "bold", color: COLORS.accent });
    c.text(RANK_NAMES[r.rank].toLowerCase(), x + 7, top + 58, { size: 7, color: COLORS.muted });
    c.text(signed(r.total), x + rw - 7, top + 55.5, { size: 15, font: "title", align: "right" });
  });
}

/** What changes during play, to fill in with a pencil. */
export function trackers(c: Canvas, s: Sheet, top: number) {
  c.plaque(LEFT, top, WIDTH, 24, { stroke: COLORS.gold }, 4);
  const label = (text: string, x: number) => c.text(text, x, top + 15, { size: 8, font: "bold", color: COLORS.accent });
  const blank = (x: number, width: number) => c.line(x, top + 17, x + width, COLORS.muted, 0.6);
  label("PV actuels", LEFT + 10);
  blank(LEFT + 55, 42);
  label("PV temporaires", LEFT + 108);
  blank(LEFT + 170, 30);
  label("Héroïsme", LEFT + 212);
  c.pips(LEFT + 251, top + 12, 0, 3, 4.2);
  label("Mourant", LEFT + 294);
  c.pips(LEFT + 329, top + 12, 0, 4, 4.2);
  label("Blessé", LEFT + 382);
  c.pips(LEFT + 411, top + 12, 0, 3, 4.2);
  label("PX", LEFT + 456);
  if (s.xp) c.text(String(s.xp), LEFT + 471, top + 15, { size: 9 });
  blank(LEFT + 470, 48);
}

/** Returns where the table ends. */
export function skillTable(c: Canvas, s: Sheet, x: number, top: number, width: number): number {
  c.heading("Compétences", x, top, width);
  // Master and legendary ranks only exist from level 7.
  const pips = s.level < 7 ? 2 : 4;
  const indent = 8 + pips * 7;
  const row = 14;
  let y = top + 19;
  [...s.skills, ...s.lores.map((l) => ({ ...l, attribute: "int" as const }))].forEach((skill, i) => {
    if (i % 2 === 0) c.rect(x, y, width, row, { fill: COLORS.paper });
    c.pips(x + 3, y + row / 2, skill.rank, pips);
    c.text(skill.name, x + indent, y + 10, { font: skill.rank ? "bold" : "regular", maxWidth: width - 50 - indent });
    c.text(ATTRIBUTE_SHORT[skill.attribute], x + width - 28, y + 10, { size: 7.5, color: COLORS.muted, align: "right" });
    c.text(signed(skill.total), x + width - 4, y + 10.2, { size: 10.5, font: "title", align: "right" });
    y += row;
  });
  c.text(pips === 2 ? "Un losange plein : qualifié. Deux : expert." : "Losanges pleins : qualifié, expert, maître, légendaire.", x + 3, y + 9, { size: 7, color: COLORS.muted });
  return y + 12;
}

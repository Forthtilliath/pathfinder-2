/** Draws the character sheet as an A4 PDF. Loaded on demand: pdf-lib is only fetched when the player asks for the file. */
import { PDFDocument, StandardFonts } from "pdf-lib";
import { slugify } from "../normalize.ts";
import { signed } from "./attributes.ts";
import { type Block, blockHeight, Canvas, type Column, COLORS, flow, type Line, PAGE } from "./pdf-canvas.ts";
import { attributes, banner, combat, frame, identity, LEFT, RIGHT, skillTable, trackers, WIDTH } from "./pdf-parts.ts";
import { formatMoney, type Sheet } from "./sheet.ts";

const BOTTOM = PAGE.height - PAGE.margin - 10;
const GAP = 18;
const SKILLS_WIDTH = 204;
/** Ruled lines for handwriting. */
const RULED = 16;

export const pdfFileName = (sheet: Sheet): string => `${slugify(sheet.name) || "personnage"}-niveau-${sheet.level}.pdf`;

const strikeLines = (s: Sheet): Line[] =>
  s.strikes.flatMap((k) => [
    { text: k.name, bold: true, right: `${k.attacks.map(signed).join(" / ")}` },
    { text: [`Dégâts ${k.damage}`, k.range && `portée ${k.range}`, ...k.traits, !k.trained && "non qualifié"].filter(Boolean).join(", "), muted: true },
  ]);

/** Names picked, then those given by a choice; a blank line when there are none. */
function spellNames(names: string[], given: string[]): Line[] {
  if (!names.length && !given.length) return [{ text: " " }];
  return [...(names.length ? [{ text: names.join(", ") }] : []), ...(given.length ? [{ text: `Donnés : ${given.join(", ")}`, muted: true }] : [])];
}

const present = (list: (Block | null)[]): Block[] => list.filter((b) => b !== null);

/** The long lists, beside the skills. */
const mainBlocks = (s: Sheet): Block[] =>
  present([
    { title: "Frappes", lines: strikeLines(s) },
    s.spells
      ? {
          title: `Sorts ${s.spells.mode}`,
          lines: [
            ...(s.spells.tradition ? [{ text: `Tradition ${s.spells.tradition.toLowerCase()}`, muted: true }] : []),
            { text: "Tours de magie", bold: true },
            ...spellNames(s.spells.cantrips, s.spells.givenCantrips),
            ...s.spells.ranks.flatMap((r) => [{ text: `Rang ${r.rank}`, bold: true, right: r.slots ? `${r.slots} par jour` : undefined }, ...spellNames(r.names, r.given)]),
          ],
        }
      : null,
    ...s.archetypeSpells.map((a) => ({
      title: `Sorts ${a.mode} (${a.name.toLowerCase()})`,
      lines: [
        { text: [a.tradition && `Tradition ${a.tradition.toLowerCase()}`, `attaque ${signed(a.attack)}`, `DD ${a.dc}`].filter(Boolean).join(", "), muted: true },
        { text: "Tours de magie", bold: true },
        ...spellNames(a.cantrips, []),
        ...a.ranks.flatMap((r) => [{ text: `Rang ${r.rank}`, bold: true, right: `${r.slots} par jour` }, ...spellNames(r.names, [])]),
      ],
    })),
    s.feats.length ? { title: "Dons", lines: s.feats.map((f) => ({ text: f.name, right: f.source, rightMuted: true })) } : null,
    s.features.length || s.choices.length || s.classNotes
      ? {
          title: "Aptitudes de classe",
          lines: [...s.choices.map((c) => ({ text: `${c.title} : ${c.value}`, bold: true })), ...(s.classNotes ? [{ text: s.classNotes }] : []), ...(s.features.length ? [{ text: s.features.join(", ") }] : [])],
        }
      : null,
  ]);

/** The short ones, under the skills while there is room. */
const sideBlocks = (s: Sheet): Block[] =>
  present([
    s.shield
      ? {
          title: "Bouclier",
          lines: [{ text: s.shield.name, bold: true, right: `CA +${s.shield.ac} levé` }, { text: `Solidité ${s.shield.hardness}, PV ${s.shield.hp}`, muted: true }],
        }
      : null,
    {
      title: "Équipement",
      lines: [
        ...s.equipment.map((e) => ({ text: e.name, right: e.quantity > 1 ? `× ${e.quantity}` : undefined })),
        { text: "Encombrement", muted: true, right: s.bulk },
        { text: "Argent", muted: true, right: formatMoney(s.money) },
      ],
    },
    { title: "Langues", lines: [{ text: s.languages || " " }] },
    s.appearance ? { title: "Apparence et personnalité", lines: [{ text: s.appearance }] } : null,
    s.notes ? { title: "Notes", lines: [{ text: s.notes }] } : null,
  ]);

/** Fills the end of a column with lines to write on. */
function ruled(c: Canvas, title: string, { x, y, width, bottom }: Column) {
  if (bottom - y < 24 + RULED * 2) return;
  c.heading(title, x, y, width);
  for (let line = y + 20 + RULED; line <= bottom; line += RULED) c.line(x, line, x + width, COLORS.rule, 0.5);
}

export async function createPdf(s: Sheet): Promise<Uint8Array<ArrayBuffer>> {
  const doc = await PDFDocument.create();
  doc.setTitle(`${s.name || "Personnage"} : feuille de personnage Pathfinder 2`);
  doc.setLanguage("fr-FR");
  const c = new Canvas(doc, {
    regular: await doc.embedFont(StandardFonts.Helvetica),
    bold: await doc.embedFont(StandardFonts.HelveticaBold),
    title: await doc.embedFont(StandardFonts.TimesRomanBold),
  });

  banner(c, s);
  identity(c, s, 101);
  attributes(c, s, 152);
  combat(c, s, 208);
  trackers(c, s, 282);

  const bodyTop = 318;
  const side: Column = { x: LEFT, y: skillTable(c, s, LEFT, bodyTop, SKILLS_WIDTH) + 10, width: SKILLS_WIDTH, bottom: BOTTOM };
  const main: Column = { x: LEFT + SKILLS_WIDTH + GAP, y: bodyTop, width: WIDTH - SKILLS_WIDTH - GAP, bottom: BOTTOM };

  const rest: Block[] = [];
  for (const block of sideBlocks(s)) {
    // Once one does not fit, the next ones follow it, in the same order.
    if (rest.length || side.y + blockHeight(c, block, side.width) > BOTTOM) rest.push(block);
    else side.y = flow(c, [block], side, () => side).y;
  }

  const half = (WIDTH - GAP) / 2;
  let index = -1;
  const next = (): Column => {
    index++;
    const left = index % 2 === 0;
    return { x: left ? LEFT : LEFT + half + GAP, y: PAGE.margin, width: half, bottom: BOTTOM, newPage: left };
  };
  const end = flow(c, [...mainBlocks(s), ...rest], main, next);
  ruled(c, "Butin et objets trouvés", end);
  // A later page stopped in its left column: the right one is still blank.
  if (index >= 0 && index % 2 === 0) ruled(c, "Journal de campagne", next());
  // Back to the first page for the room left under the skills.
  const pages = doc.getPages();
  c.page = pages[0];
  ruled(c, "À retenir", side);

  pages.forEach((page, i) => {
    c.page = page;
    frame(c);
    c.text("Créé avec PF2 en français. Pathfinder est une marque de Paizo Inc.", LEFT, PAGE.height - 24, { size: 7, color: COLORS.muted });
    c.text(`${i + 1} / ${pages.length}`, RIGHT, PAGE.height - 24, { size: 7, color: COLORS.muted, align: "right" });
  });
  // pdf-lib types its result over any buffer; copied so it can go straight into a Blob.
  return new Uint8Array(await doc.save());
}

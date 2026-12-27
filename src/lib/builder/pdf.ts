/** Draws the character sheet as an A4 PDF. Loaded on demand: pdf-lib is only fetched when the player asks for the file. */
import { PDFDocument, StandardFonts } from "pdf-lib";
import { slugify } from "../normalize.ts";
import { ATTRIBUTE_SHORT, signed } from "./attributes.ts";
import { type Block, Canvas, type Column, COLORS, flow, type Line, PAGE } from "./pdf-canvas.ts";
import { formatMetres, formatMoney, RANK_NAMES, type Sheet } from "./sheet.ts";

const LEFT = PAGE.margin;
const RIGHT = PAGE.width - PAGE.margin;
const WIDTH = RIGHT - LEFT;
const BOTTOM = PAGE.height - PAGE.margin - 14;
const GAP = 14;

export const pdfFileName = (sheet: Sheet): string => `${slugify(sheet.name) || "personnage"}-niveau-${sheet.level}.pdf`;

const orBlank = (n: number | null): string => (n === null ? "" : String(n));

function header(c: Canvas, s: Sheet): number {
  c.text(s.name || "Personnage sans nom", LEFT, 56, { size: 24, font: "title", color: COLORS.accent, maxWidth: WIDTH - 90 });
  c.text(`Niveau ${s.level}`, RIGHT, 56, { size: 13, font: "title", align: "right" });
  if (s.concept) c.text(s.concept, LEFT, 70, { size: 9.5, color: COLORS.muted, maxWidth: WIDTH });
  c.line(LEFT, 77, RIGHT, COLORS.accent, 1.4);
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
  const cell = WIDTH / 4;
  fields.forEach(([label, value], i) => {
    const x = LEFT + (i % 4) * cell;
    const y = 88 + Math.floor(i / 4) * 25;
    c.text(label.toUpperCase(), x, y, { size: 6.5, color: COLORS.muted });
    c.text(value ?? "", x, y + 11, { size: 10, font: "bold", maxWidth: cell - 8 });
    c.line(x, y + 14, x + cell - 8);
  });
  return 140;
}

interface Box {
  label: string;
  value: string;
  note?: string;
  strong?: boolean;
}

function boxes(c: Canvas, list: Box[], y: number, height: number) {
  const width = (WIDTH - (list.length - 1) * 6) / list.length;
  list.forEach((b, i) => {
    const x = LEFT + i * (width + 6);
    c.rect(x, y, width, height, { fill: COLORS.paper, stroke: b.strong ? COLORS.accent : COLORS.rule });
    c.text(b.label.toUpperCase(), x + width / 2, y + 10, { size: 6.5, align: "center", color: COLORS.accent, font: "bold", maxWidth: width - 6 });
    c.text(b.value, x + width / 2, y + 29, { size: 18, align: "center", font: "title", maxWidth: width - 6 });
    if (b.note) c.text(b.note, x + width / 2, y + height - 5, { size: 6.5, align: "center", color: COLORS.muted, maxWidth: width - 6 });
  });
}

/** Returns where the table ends. */
function skillTable(c: Canvas, s: Sheet, x: number, top: number, width: number): number {
  c.heading("Compétences", x, top, width);
  // Master and legendary ranks only exist from level 7.
  const pips = s.level < 7 ? 2 : 4;
  let y = top + 26;
  for (const skill of [...s.skills, ...s.lores.map((l) => ({ ...l, attribute: "int" as const }))]) {
    c.pips(x + 3, y - 5.5, skill.rank, pips);
    c.text(skill.name, x + 7 + pips * 7, y, { font: skill.rank ? "bold" : "regular", maxWidth: width - 62 - pips * 7 });
    c.text(ATTRIBUTE_SHORT[skill.attribute], x + width - 32, y, { size: 7.5, color: COLORS.muted, align: "right" });
    c.text(signed(skill.total), x + width - 5, y, { size: 10, font: "bold", align: "right" });
    c.line(x, y + 3.5, x + width);
    y += 14.4;
  }
  c.text(pips === 2 ? "Un carré plein : qualifié. Deux : expert." : "Carrés pleins : qualifié, expert, maître, légendaire.", x + 3, y + 1, { size: 7, color: COLORS.muted });
  return y + 1;
}

function strikeLines(s: Sheet): Line[] {
  return s.strikes.flatMap((k) => [
    { text: k.name, bold: true, right: `${k.attacks.map(signed).join(" / ")}` },
    { text: [`Dégâts ${k.damage}`, k.range && `portée ${k.range}`, ...k.traits, !k.trained && "non qualifié"].filter(Boolean).join(", "), muted: true },
  ]);
}

function blocks(s: Sheet): Block[] {
  const list: (Block | null)[] = [
    { title: "Frappes", lines: strikeLines(s) },
    s.shield
      ? {
          title: "Bouclier",
          lines: [{ text: s.shield.name, bold: true, right: `CA +${s.shield.ac} levé` }, { text: `Solidité ${s.shield.hardness}, PV ${s.shield.hp}`, muted: true }],
        }
      : null,
    s.feats.length ? { title: "Dons", lines: s.feats.map((f) => ({ text: f.name, right: f.source })) } : null,
    s.features.length || s.choices.length || s.classNotes
      ? {
          title: "Aptitudes de classe",
          lines: [
            ...s.choices.map((c) => ({ text: `${c.title} : ${c.value}`, bold: true })),
            ...(s.classNotes ? [{ text: s.classNotes }] : []),
            ...s.features.map((f) => ({ text: f })),
          ],
        }
      : null,
    s.spells
      ? {
          title: `Sorts ${s.spells.mode}`,
          lines: [
            { text: `Tradition : ${s.spells.tradition.toLowerCase()}` },
            { text: "Tours de magie", bold: true },
            { text: s.spells.cantrips.join(", ") || " " },
            ...s.spells.ranks.flatMap((r) => [
              { text: `Rang ${r.rank}`, bold: true, right: r.slots ? `${r.slots} par jour` : undefined },
              { text: r.names.join(", ") || " " },
            ]),
          ],
        }
      : null,
    {
      title: "Équipement",
      lines: [
        ...s.equipment.map((e) => ({ text: e.name, right: e.quantity > 1 ? `× ${e.quantity}` : undefined })),
        { text: "Encombrement", muted: true, right: s.bulk },
        { text: "Argent restant", muted: true, right: formatMoney(s.money) },
      ],
    },
    { title: "Langues", lines: [{ text: s.languages || " " }] },
    s.appearance ? { title: "Apparence et personnalité", lines: [{ text: s.appearance }] } : null,
    s.notes ? { title: "Notes", lines: [{ text: s.notes }] } : null,
  ];
  return list.filter((b) => b !== null);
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

  const top = header(c, s);
  boxes(
    c,
    s.attributes.map((a) => ({ label: a.name, value: signed(a.mod), strong: a.key, note: a.key ? "attribut essentiel" : undefined })),
    top,
    42,
  );
  boxes(
    c,
    [
      { label: "Points de vie", value: orBlank(s.hp), strong: true, note: "maximum" },
      { label: "Classe d'armure", value: String(s.ac), strong: true, note: s.acDetail },
      { label: "Vitesse", value: s.speed === null ? "" : formatMetres(s.speed), strong: true },
      { label: "DD de classe", value: orBlank(s.classDc) },
      { label: "DD des sorts", value: orBlank(s.spellDc), note: s.spellAttack === null ? undefined : `attaque ${signed(s.spellAttack)}` },
    ],
    top + 48,
    42,
  );
  const rated = [...(s.perception ? [s.perception] : []), ...s.saves];
  boxes(
    c,
    rated.map((r) => ({ label: r.name, value: signed(r.total), note: RANK_NAMES[r.rank].toLowerCase() })),
    top + 96,
    42,
  );

  const bodyTop = top + 150;
  const skillsWidth = 200;
  const skillsBottom = skillTable(c, s, LEFT, bodyTop, skillsWidth);

  const half = (WIDTH - GAP) / 2;
  let index = -2;
  const next = (): Column => {
    index++;
    // The room left under the skills comes before a second page.
    if (index === -1) return { x: LEFT, y: skillsBottom + 12, width: skillsWidth, bottom: BOTTOM };
    const left = index % 2 === 0;
    return { x: left ? LEFT : LEFT + half + GAP, y: PAGE.margin, width: half, bottom: BOTTOM, newPage: left };
  };
  flow(c, blocks(s), { x: LEFT + skillsWidth + GAP, y: bodyTop, width: WIDTH - skillsWidth - GAP, bottom: BOTTOM }, next);

  const pages = doc.getPages();
  pages.forEach((page, i) => {
    c.page = page;
    c.text("Créé avec PF2 en français. Pathfinder est une marque de Paizo Inc.", LEFT, PAGE.height - 20, { size: 7, color: COLORS.muted });
    c.text(`${i + 1} / ${pages.length}`, RIGHT, PAGE.height - 20, { size: 7, color: COLORS.muted, align: "right" });
  });
  // pdf-lib types its result over any buffer; copied so it can go straight into a Blob.
  return new Uint8Array(await doc.save());
}

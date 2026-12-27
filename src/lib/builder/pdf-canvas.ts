/** Small drawing layer over pdf-lib: coordinates from the top left, text that never fails on odd characters, column flow. */
import { type PDFDocument, type PDFFont, type PDFPage, rgb } from "pdf-lib";

export const PAGE = { width: 595.28, height: 841.89, margin: 34 };
export const COLORS = {
  ink: rgb(0.11, 0.14, 0.13),
  muted: rgb(0.34, 0.38, 0.36),
  rule: rgb(0.76, 0.78, 0.75),
  accent: rgb(0.42, 0.114, 0.149),
  paper: rgb(0.973, 0.957, 0.925),
  gold: rgb(0.72, 0.57, 0.31),
  white: rgb(1, 1, 1),
};
export type Color = (typeof COLORS)[keyof typeof COLORS];

export interface Fonts {
  regular: PDFFont;
  bold: PDFFont;
  title: PDFFont;
}

/** The standard PDF fonts only hold Western European characters: the rest is replaced, never thrown on. */
export function printable(text: string, supported: Set<number>): string {
  const clean = text
    .replace(/[\u202f\u00a0\s]+/g, " ")
    .replace(/[−‑]/g, "-")
    .normalize("NFC");
  return [...clean].map((c) => (supported.has(c.codePointAt(0)!) ? c : "?")).join("");
}

export interface TextOptions {
  size?: number;
  font?: keyof Fonts;
  color?: Color;
  align?: "left" | "center" | "right";
  /** Text is shrunk, then cut, to fit. */
  maxWidth?: number;
}

export class Canvas {
  page: PDFPage;
  private supported: Set<number>;

  constructor(
    readonly doc: PDFDocument,
    readonly fonts: Fonts,
  ) {
    this.page = doc.addPage([PAGE.width, PAGE.height]);
    this.supported = new Set(fonts.regular.getCharacterSet());
  }

  addPage() {
    this.page = this.doc.addPage([PAGE.width, PAGE.height]);
  }

  /** y is the baseline, from the top of the page. For "right" and "center", x is the right edge or the middle. */
  text(value: string, x: number, y: number, { size = 9, font = "regular", color = COLORS.ink, align = "left", maxWidth }: TextOptions = {}) {
    const f = this.fonts[font];
    let content = printable(value, this.supported);
    let fitted = size;
    if (maxWidth) {
      while (fitted > size * 0.7 && f.widthOfTextAtSize(content, fitted) > maxWidth) fitted -= 0.25;
      if (f.widthOfTextAtSize(content, fitted) > maxWidth) {
        while (content && f.widthOfTextAtSize(`${content}…`, fitted) > maxWidth) content = content.slice(0, -1);
        content = `${content.trimEnd()}…`;
      }
    }
    const width = f.widthOfTextAtSize(content, fitted);
    const left = align === "right" ? x - width : align === "center" ? x - width / 2 : x;
    this.page.drawText(content, { x: left, y: PAGE.height - y, size: fitted, font: f, color });
  }

  rect(x: number, y: number, width: number, height: number, { fill, stroke }: { fill?: Color; stroke?: Color } = {}) {
    this.page.drawRectangle({ x, y: PAGE.height - y - height, width, height, color: fill, borderColor: stroke, borderWidth: stroke ? 0.8 : 0 });
  }

  /** SVG path placed by its top left corner. */
  shape(path: string, x: number, y: number, { fill, stroke, thickness = 0.9 }: { fill?: Color; stroke?: Color; thickness?: number } = {}) {
    this.page.drawSvgPath(path, { x, y: PAGE.height - y, color: fill, borderColor: stroke, borderWidth: stroke ? thickness : 0 });
  }

  /** Rectangle with cut corners. */
  plaque(x: number, y: number, w: number, h: number, options: { fill?: Color; stroke?: Color }, cut = 5) {
    this.shape(`M${cut} 0 H${w - cut} L${w} ${cut} V${h - cut} L${w - cut} ${h} H${cut} L0 ${h - cut} V${cut} Z`, x, y, options);
  }

  /** Diamond placed by its centre. */
  diamond(cx: number, cy: number, r: number, options: { fill?: Color; stroke?: Color; thickness?: number }) {
    this.shape(`M0 ${-r} L${r} 0 L0 ${r} L${-r} 0 Z`, cx, cy, options);
  }

  line(x1: number, y: number, x2: number, color: Color = COLORS.rule, thickness = 0.6) {
    this.page.drawLine({ start: { x: x1, y: PAGE.height - y }, end: { x: x2, y: PAGE.height - y }, color, thickness });
  }

  /** Section title over a gold rule ended by a diamond. */
  heading(title: string, x: number, y: number, width: number) {
    this.text(title, x, y + 10, { size: 12, font: "title", color: COLORS.accent, maxWidth: width - 12 });
    this.line(x, y + 14.5, x + width - 5, COLORS.gold, 0.9);
    this.diamond(x + width - 3, y + 14.5, 3, { fill: COLORS.gold });
  }

  /** Diamonds filled up to the rank; y is their middle. */
  pips(x: number, y: number, rank: number, total: number, size = 2.7) {
    for (let i = 0; i < total; i++) this.diamond(x + size + i * (size * 2 + 1.6), y, size, { stroke: COLORS.accent, thickness: 0.7, fill: i < rank ? COLORS.accent : COLORS.white });
  }

  wrap(value: string, width: number, size: number, font: keyof Fonts = "regular"): string[] {
    const f = this.fonts[font];
    const lines: string[] = [];
    for (const paragraph of value.split(/\r?\n/)) {
      let line = "";
      for (const word of printable(paragraph, this.supported).split(" ")) {
        let rest = word;
        const joined = line ? `${line} ${rest}` : rest;
        if (f.widthOfTextAtSize(joined, size) <= width) {
          line = joined;
          continue;
        }
        if (line) lines.push(line);
        // A single word longer than the line is broken anywhere.
        while (f.widthOfTextAtSize(rest, size) > width) {
          let n = rest.length - 1;
          while (n > 1 && f.widthOfTextAtSize(rest.slice(0, n), size) > width) n--;
          lines.push(rest.slice(0, n));
          rest = rest.slice(n);
        }
        line = rest;
      }
      lines.push(line);
    }
    return lines;
  }
}

export interface Line {
  text: string;
  bold?: boolean;
  muted?: boolean;
  /** Shown at the right edge of the same line. */
  right?: string;
  /** The right part is a side note, not a value. */
  rightMuted?: boolean;
}

export interface Block {
  title: string;
  lines: Line[];
}

export interface Column {
  x: number;
  y: number;
  width: number;
  bottom: number;
  /** First column of a new page. */
  newPage?: boolean;
}

const LINE = 11.8;
const HEADING = 18;
const SIZE = 9;
const SPACE = 12;

/** Height a block takes in a column of this width. */
export function blockHeight(canvas: Canvas, block: Block, width: number): number {
  const rows = block.lines.reduce((n, l) => n + canvas.wrap(l.text, width - 4 - rightWidth(canvas, l), SIZE, l.bold ? "bold" : "regular").length, 0);
  return HEADING + rows * LINE + SPACE;
}

const rightWidth = (canvas: Canvas, line: Line) => (line.right ? canvas.fonts.bold.widthOfTextAtSize(line.right, SIZE) + 8 : 0);

/** Pours blocks into columns, one after the other; `next` gives the column that follows. Returns where the last one stops. */
export function flow(canvas: Canvas, blocks: Block[], first: Column, next: () => Column): Column {
  let column = first;
  let y = column.y;
  const advance = () => {
    column = next();
    if (column.newPage) canvas.addPage();
    y = column.y;
  };
  /** Section title, in the next column when it would stand alone at the bottom of this one. */
  const open = (title: string) => {
    while (y + HEADING + LINE * 2 > column.bottom) advance();
    canvas.heading(title, column.x, y, column.width);
    y += HEADING + LINE - 2;
  };
  for (const block of blocks) {
    open(block.title);
    for (const line of block.lines) {
      const font = line.bold ? "bold" : "regular";
      const color = line.muted ? COLORS.muted : COLORS.ink;
      const rows = canvas.wrap(line.text, column.width - 4 - rightWidth(canvas, line), SIZE, font);
      rows.forEach((row, i) => {
        // A bold line introduces the next one: they stay together.
        if (y + (line.bold ? LINE : 0) > column.bottom) {
          advance();
          open(`${block.title} (suite)`);
        }
        canvas.text(row, column.x + 2, y, { size: SIZE, font, color });
        if (i === 0 && line.right) canvas.text(line.right, column.x + column.width - 2, y, { size: line.rightMuted ? 8 : SIZE, font: line.rightMuted ? "regular" : "bold", color: line.rightMuted ? COLORS.muted : COLORS.ink, align: "right" });
        y += LINE;
      });
    }
    y += SPACE - LINE + 2;
  }
  return { ...column, y, newPage: false };
}

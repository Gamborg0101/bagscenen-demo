// A small, dependency-free PDF writer for simple A4 documents (reports, receipts).
// Uses only the standard 14 fonts Helvetica and Helvetica-Bold with WinAnsiEncoding,
// so text is encoded as Windows-1252 bytes and measured with the AFM glyph widths.

export type PdfBlock =
  | { kind: "title"; text: string }
  | { kind: "subtitle"; text: string }
  | { kind: "heading"; text: string }
  | { kind: "text"; text: string }
  | { kind: "pairs"; rows: [string, string][] }
  | {
      kind: "table";
      columns: { label: string; width: number; align?: "left" | "right" }[];
      rows: string[][];
      footer?: string[];
    }
  | { kind: "list"; items: string[] }
  | { kind: "small"; text: string };

const PAGE_W = 595.28;
const PAGE_H = 841.89;
const MARGIN = 42.52; // 15 mm
export const CONTENT_WIDTH = PAGE_W - 2 * MARGIN;
const TOP = PAGE_H - MARGIN;
const BOTTOM = MARGIN;
const FOOTER_BASELINE = MARGIN - 18;
const GREY = "0.45";

// --- Encoding and glyph widths ---------------------------------------------------------

// Helvetica / Helvetica-Bold AFM widths (per 1000 em) for 0x20..0x7E.
// prettier-ignore
const ASCII_REGULAR = [
  278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
  278, 278, 584, 584, 584, 556, 1015,
  667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611,
  278, 278, 278, 469, 556, 333,
  556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500,
  334, 260, 334, 584,
];
// prettier-ignore
const ASCII_BOLD = [
  278, 333, 474, 556, 556, 889, 722, 238, 333, 333, 389, 584, 278, 333, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 556, 556, 556,
  333, 333, 584, 584, 584, 611, 975,
  722, 722, 722, 722, 667, 611, 778, 722, 278, 556, 722, 611, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611,
  333, 278, 333, 584, 556, 333,
  556, 611, 556, 611, 556, 333, 611, 611, 278, 278, 556, 278, 889, 611, 611, 611, 611, 389, 556, 333, 611, 556, 778, 556, 556, 500,
  389, 280, 389, 584,
];
// 0xA0..0xFF (Latin-1 upper half, identical in cp1252).
// prettier-ignore
const LATIN1_REGULAR = [
  278, 333, 556, 556, 556, 556, 260, 556, 333, 737, 370, 556, 584, 333, 737, 333,
  400, 584, 333, 333, 333, 556, 537, 278, 333, 333, 365, 556, 834, 834, 834, 611,
  667, 667, 667, 667, 667, 667, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278,
  722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611,
  556, 556, 556, 556, 556, 556, 889, 500, 556, 556, 556, 556, 278, 278, 278, 278,
  556, 556, 556, 556, 556, 556, 556, 584, 611, 556, 556, 556, 556, 500, 556, 500,
];
// prettier-ignore
const LATIN1_BOLD = [
  278, 333, 556, 556, 556, 556, 280, 556, 333, 737, 370, 556, 584, 333, 737, 333,
  400, 584, 333, 333, 333, 611, 556, 278, 333, 333, 365, 556, 834, 834, 834, 611,
  722, 722, 722, 722, 722, 722, 1000, 722, 667, 667, 667, 667, 278, 278, 278, 278,
  722, 722, 778, 778, 778, 778, 778, 584, 778, 722, 722, 722, 722, 667, 667, 611,
  556, 556, 556, 556, 556, 556, 889, 556, 556, 556, 556, 556, 278, 278, 278, 278,
  611, 611, 611, 611, 611, 611, 611, 584, 611, 611, 611, 611, 611, 556, 611, 556,
];
// cp1252 0x80..0x9F extras: Unicode code point -> [byte, regular width, bold width].
const CP1252_EXTRAS: Record<number, [number, number, number]> = {
  0x20ac: [0x80, 556, 556], // €
  0x201a: [0x82, 222, 278], // ‚
  0x0192: [0x83, 556, 556], // ƒ
  0x201e: [0x84, 333, 500], // „
  0x2026: [0x85, 1000, 1000], // …
  0x2020: [0x86, 556, 556], // †
  0x2021: [0x87, 556, 556], // ‡
  0x02c6: [0x88, 333, 333], // ˆ
  0x2030: [0x89, 1000, 1000], // ‰
  0x0160: [0x8a, 667, 667], // Š
  0x2039: [0x8b, 333, 333], // ‹
  0x0152: [0x8c, 1000, 1000], // Œ
  0x017d: [0x8e, 611, 611], // Ž
  0x2018: [0x91, 222, 278], // ‘
  0x2019: [0x92, 222, 278], // ’
  0x201c: [0x93, 333, 500], // “
  0x201d: [0x94, 333, 500], // ”
  0x2022: [0x95, 350, 350], // •
  0x2013: [0x96, 556, 556], // –
  0x2014: [0x97, 1000, 1000], // —
  0x02dc: [0x98, 333, 333], // ˜
  0x2122: [0x99, 1000, 1000], // ™
  0x0161: [0x9a, 500, 556], // š
  0x203a: [0x9b, 333, 333], // ›
  0x0153: [0x9c, 944, 944], // œ
  0x017e: [0x9e, 500, 500], // ž
  0x0178: [0x9f, 667, 667], // Ÿ
};

const WIDTHS_REGULAR = new Array<number>(256).fill(0);
const WIDTHS_BOLD = new Array<number>(256).fill(0);
ASCII_REGULAR.forEach((w, i) => (WIDTHS_REGULAR[0x20 + i] = w));
ASCII_BOLD.forEach((w, i) => (WIDTHS_BOLD[0x20 + i] = w));
LATIN1_REGULAR.forEach((w, i) => (WIDTHS_REGULAR[0xa0 + i] = w));
LATIN1_BOLD.forEach((w, i) => (WIDTHS_BOLD[0xa0 + i] = w));
for (const [byte, regular, bold] of Object.values(CP1252_EXTRAS)) {
  WIDTHS_REGULAR[byte] = regular;
  WIDTHS_BOLD[byte] = bold;
}

const QUESTION = 0x3f;

/** Windows-1252 byte for one character; "?" for anything the fonts can't show. */
function cp1252Byte(ch: string): number {
  const cp = ch.codePointAt(0) ?? QUESTION;
  if (cp === 0x09) return 0x20;
  if (cp >= 0x20 && cp <= 0x7e) return cp;
  if (cp >= 0xa0 && cp <= 0xff) return cp;
  return CP1252_EXTRAS[cp]?.[0] ?? QUESTION;
}

/** Encode text as a "binary string" (one char per cp1252 byte). Soft hyphens are dropped. */
function encode(text: string): string {
  let out = "";
  for (const ch of text.normalize("NFC")) {
    if (ch === "­") continue;
    out += String.fromCharCode(cp1252Byte(ch));
  }
  return out;
}

/** Width of `text` in points, set in Helvetica (or Helvetica-Bold) at `size`. */
export function measure(text: string, bold: boolean, size: number): number {
  const widths = bold ? WIDTHS_BOLD : WIDTHS_REGULAR;
  const bytes = encode(text);
  let total = 0;
  for (let i = 0; i < bytes.length; i++) total += widths[bytes.charCodeAt(i)];
  return (total * size) / 1000;
}

/** PDF literal string of cp1252 bytes, with ( ) \ escaped. */
function pdfLiteral(text: string): string {
  return "(" + encode(text).replace(/[()\\]/g, (c) => "\\" + c) + ")";
}

/** Wrap text to `maxWidth`: "\n" starts a new line, breaks on spaces, hard-breaks long words. */
function wrap(text: string, bold: boolean, size: number, maxWidth: number): string[] {
  const lines: string[] = [];
  for (const paragraph of text.replace(/\r\n?/g, "\n").split("\n")) {
    const words = paragraph.split(/[ \t]+/).filter((w) => w.length > 0);
    let current = "";
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word;
      if (measure(candidate, bold, size) <= maxWidth) {
        current = candidate;
        continue;
      }
      if (current) lines.push(current);
      current = "";
      if (measure(word, bold, size) <= maxWidth) {
        current = word;
        continue;
      }
      // Hard-break a word that is wider than the line on its own.
      let piece = "";
      for (const ch of word) {
        if (piece && measure(piece + ch, bold, size) > maxWidth) {
          lines.push(piece);
          piece = "";
        }
        piece += ch;
      }
      current = piece;
    }
    lines.push(current);
  }
  return lines;
}

// --- Drawing primitives --------------------------------------------------------------------

function num(n: number): string {
  return String(Math.round(n * 100) / 100);
}

function lineHeight(size: number): number {
  return size * 1.35;
}

function baselineFor(top: number, size: number): number {
  return top - size * 0.93;
}

function textOp(x: number, baseline: number, size: number, bold: boolean, grey: boolean, text: string): string {
  if (!text) return "";
  return `BT /${bold ? "F2" : "F1"} ${num(size)} Tf ${grey ? GREY : "0"} g ${num(x)} ${num(baseline)} Td ${pdfLiteral(text)} Tj ET\n`;
}

function ruleOp(x1: number, x2: number, y: number): string {
  return `${GREY} G 0.5 w ${num(x1)} ${num(y)} m ${num(x2)} ${num(y)} l S\n`;
}

// --- Layout --------------------------------------------------------------------------------

/** An unbreakable piece of content: never split across pages. */
type Unit = {
  height: number;
  spaceBefore: number;
  keepWithNext?: boolean;
  draw: (top: number) => string;
};

type TextStyle = { size: number; bold: boolean; grey: boolean };

function textUnits(text: string, style: TextStyle, spaceBefore: number, x = MARGIN, width = CONTENT_WIDTH): Unit[] {
  const lh = lineHeight(style.size);
  return wrap(text, style.bold, style.size, width).map((line, i) => ({
    height: lh,
    spaceBefore: i === 0 ? spaceBefore : 0,
    draw: (top) => textOp(x, baselineFor(top, style.size), style.size, style.bold, style.grey, line),
  }));
}

const BODY = 10;

function blockUnits(block: PdfBlock): Unit[] {
  switch (block.kind) {
    case "title":
      return textUnits(block.text, { size: 18, bold: true, grey: false }, 0);
    case "subtitle":
      return textUnits(block.text, { size: BODY, bold: false, grey: true }, 2);
    case "heading": {
      const units = textUnits(block.text.toLocaleUpperCase("da-DK"), { size: 9, bold: true, grey: false }, 16);
      const last = units[units.length - 1];
      last.keepWithNext = true;
      last.height += 3;
      return units;
    }
    case "text":
      return textUnits(block.text, { size: BODY, bold: false, grey: false }, 6);
    case "small":
      return textUnits(block.text, { size: 8, bold: false, grey: true }, 6);
    case "list": {
      const indent = 14;
      const units: Unit[] = [];
      block.items.forEach((item, index) => {
        const lines = textUnits(item, { size: BODY, bold: false, grey: false }, index === 0 ? 6 : 2, MARGIN + indent, CONTENT_WIDTH - indent);
        const first = lines[0];
        const drawFirst = first.draw;
        first.draw = (top) => textOp(MARGIN + 3, baselineFor(top, BODY), BODY, false, false, "•") + drawFirst(top);
        units.push(...lines);
      });
      return units;
    }
    case "pairs": {
      const gap = 12;
      const labelWidth = Math.min(
        Math.max(0, ...block.rows.map(([label]) => measure(label, false, BODY))),
        CONTENT_WIDTH * 0.35,
      );
      const valueX = MARGIN + labelWidth + gap;
      const valueWidth = CONTENT_WIDTH - labelWidth - gap;
      const lh = lineHeight(BODY);
      return block.rows.map(([label, value], index) => {
        const labelLines = wrap(label, false, BODY, labelWidth);
        const valueLines = wrap(value, false, BODY, valueWidth);
        return {
          height: Math.max(labelLines.length, valueLines.length) * lh + 2,
          spaceBefore: index === 0 ? 6 : 0,
          draw: (top) =>
            labelLines.map((l, i) => textOp(MARGIN, baselineFor(top - i * lh, BODY), BODY, false, true, l)).join("") +
            valueLines.map((l, i) => textOp(valueX, baselineFor(top - i * lh, BODY), BODY, false, false, l)).join(""),
        };
      });
    }
    case "table":
      return tableUnits(block);
  }
}

function tableUnits(block: Extract<PdfBlock, { kind: "table" }>): Unit[] {
  const padX = 4;
  const padY = 3;
  const lh = lineHeight(BODY);
  const total = block.columns.reduce((sum, c) => sum + Math.max(0, c.width), 0);
  const scale = total > CONTENT_WIDTH ? CONTENT_WIDTH / total : 1;
  const widths = block.columns.map((c) => Math.max(0, c.width) * scale);
  const xs: number[] = [];
  widths.reduce((x, w) => (xs.push(x), x + w), MARGIN);
  const right = MARGIN + widths.reduce((a, b) => a + b, 0);

  const row = (cells: string[], bold: boolean, rule: "below" | "above" | null, spaceBefore: number, keepWithNext = false): Unit => {
    const wrapped = block.columns.map((_, i) => wrap(cells[i] ?? "", bold, BODY, Math.max(1, widths[i] - 2 * padX)));
    const height = Math.max(1, ...wrapped.map((l) => l.length)) * lh + 2 * padY;
    return {
      height,
      spaceBefore,
      keepWithNext,
      draw: (top) => {
        let ops = "";
        wrapped.forEach((lines, col) => {
          const align = block.columns[col].align ?? "left";
          lines.forEach((line, i) => {
            const x =
              align === "right" ? xs[col] + widths[col] - padX - measure(line, bold, BODY) : xs[col] + padX;
            ops += textOp(x, baselineFor(top - padY - i * lh, BODY), BODY, bold, false, line);
          });
        });
        if (rule === "below") ops += ruleOp(MARGIN, right, top - height);
        if (rule === "above") ops += ruleOp(MARGIN, right, top);
        return ops;
      },
    };
  };

  return [
    row(block.columns.map((c) => c.label), true, "below", 8, block.rows.length > 0),
    ...block.rows.map((cells) => row(cells, false, null, 0)),
    ...(block.footer ? [row(block.footer, true, "above", 0)] : []),
  ];
}

function paginate(units: Unit[]): string[] {
  const pages: string[] = [];
  let ops = "";
  let y = TOP;
  units.forEach((unit, i) => {
    let need = unit.spaceBefore + unit.height;
    const next = units[i + 1];
    if (unit.keepWithNext && next) need += next.spaceBefore + next.height;
    if (y < TOP && y - need < BOTTOM) {
      pages.push(ops);
      ops = "";
      y = TOP;
    }
    if (y < TOP) y -= unit.spaceBefore;
    ops += unit.draw(y);
    y -= unit.height;
  });
  pages.push(ops);
  return pages;
}

function truncate(text: string, size: number, maxWidth: number): string {
  if (measure(text, false, size) <= maxWidth) return text;
  let out = text;
  while (out && measure(out + "…", false, size) > maxWidth) out = out.slice(0, -1);
  return out + "…";
}

function footerOps(page: number, count: number, footer: string | undefined): string {
  const size = 8;
  const label = `Side ${page} af ${count}`;
  const labelWidth = measure(label, false, size);
  let ops = textOp(MARGIN + CONTENT_WIDTH - labelWidth, FOOTER_BASELINE, size, false, true, label);
  if (footer) {
    const text = truncate(footer.replace(/\s+/g, " "), size, CONTENT_WIDTH - labelWidth - 12);
    ops += textOp(MARGIN, FOOTER_BASELINE, size, false, true, text);
  }
  return ops;
}

// --- File structure ------------------------------------------------------------------------

/** PDF text string for the document info: plain ASCII as an escaped literal, else UTF-16BE. */
function infoString(text: string): string {
  if (/^[\x20-\x7e]*$/.test(text)) return "(" + text.replace(/[()\\]/g, (c) => "\\" + c) + ")";
  let hex = "FEFF";
  for (let i = 0; i < text.length; i++) hex += text.charCodeAt(i).toString(16).padStart(4, "0").toUpperCase();
  return `<${hex}>`;
}

/** Render blocks to a complete A4 PDF file. */
export function renderPdf(blocks: PdfBlock[], opts: { title: string; footer?: string }): Uint8Array {
  const pages = paginate(blocks.flatMap(blockUnits));

  // Object numbers: 1 catalog, 2 pages, 3 Helvetica, 4 Helvetica-Bold, 5 info, then page + content pairs.
  const objects: string[] = [];
  const pageIds = pages.map((_, i) => 6 + i * 2);
  objects[1] = "<< /Type /Catalog /Pages 2 0 R >>";
  objects[2] = `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(" ")}] /Count ${pages.length} >>`;
  objects[3] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>";
  objects[4] = "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>";
  objects[5] = `<< /Title ${infoString(opts.title)} /Producer (simple-pdf) >>`;
  pages.forEach((ops, i) => {
    const content = ops + footerOps(i + 1, pages.length, opts.footer);
    objects[pageIds[i]] =
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${num(PAGE_W)} ${num(PAGE_H)}] ` +
      `/Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${pageIds[i] + 1} 0 R >>`;
    objects[pageIds[i] + 1] = `<< /Length ${content.length} >>\nstream\n${content}\nendstream`;
  });

  // Everything is a "binary string" (one char per byte), so string length = byte offset.
  let out = "%PDF-1.4\n%\xe2\xe3\xcf\xd3\n";
  const offsets: number[] = [];
  for (let id = 1; id < objects.length; id++) {
    offsets[id] = out.length;
    out += `${id} 0 obj\n${objects[id]}\nendobj\n`;
  }
  const xref = out.length;
  out += `xref\n0 ${objects.length}\n0000000000 65535 f \n`;
  for (let id = 1; id < objects.length; id++) out += `${String(offsets[id]).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length} /Root 1 0 R /Info 5 0 R >>\nstartxref\n${xref}\n%%EOF`;

  const bytes = new Uint8Array(out.length);
  for (let i = 0; i < out.length; i++) bytes[i] = out.charCodeAt(i);
  return bytes;
}

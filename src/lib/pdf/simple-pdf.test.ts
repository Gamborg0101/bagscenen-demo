import { describe, expect, it } from "vitest";
import { CONTENT_WIDTH, measure, renderPdf, type PdfBlock } from "./simple-pdf";

/** One char per byte, so string indices are byte offsets. */
function asBinary(bytes: Uint8Array): string {
  let s = "";
  for (let i = 0; i < bytes.length; i++) s += String.fromCharCode(bytes[i]);
  return s;
}

function render(blocks: PdfBlock[], footer?: string): string {
  return asBinary(renderPdf(blocks, { title: "Test", footer }));
}

function pageCount(pdf: string): number {
  return (pdf.match(/\/Type \/Page(?!s)/g) ?? []).length;
}

/** Text of every `(...) Tj` at the given font size, unescaped. */
function shownLines(pdf: string, size: number): string[] {
  const re = new RegExp(`/F[12] ${size} Tf [^\\n]*?\\(((?:\\\\.|[^\\\\)])*)\\) Tj`, "g");
  return Array.from(pdf.matchAll(re), (m) => m[1].replace(/\\(.)/g, "$1"));
}

describe("renderPdf", () => {
  it("writes a PDF header and ends with %%EOF", () => {
    const pdf = render([{ kind: "title", text: "Hej" }]);
    expect(pdf.startsWith("%PDF-1.")).toBe(true);
    expect(pdf.endsWith("%%EOF")).toBe(true);
  });

  it("has an xref table whose offsets point at each object", () => {
    const pdf = render([
      { kind: "title", text: "Rapport" },
      { kind: "text", text: "æøå ÆØÅ – “citat” …" },
      { kind: "table", columns: [{ label: "A", width: 200 }], rows: Array.from({ length: 120 }, (_, i) => [`Række ${i}`]) },
    ]);
    const startxref = Number(/startxref\n(\d+)\n%%EOF$/.exec(pdf)?.[1]);
    expect(pdf.slice(startxref, startxref + 5)).toBe("xref\n");
    const header = /^xref\n0 (\d+)\n/.exec(pdf.slice(startxref));
    expect(header).not.toBeNull();
    const size = Number(header![1]);
    expect(size).toBeGreaterThan(6);
    const entries = pdf.slice(startxref + header![0].length).split("\n").slice(0, size);
    expect(entries[0]).toBe("0000000000 65535 f ");
    for (let id = 1; id < size; id++) {
      const m = /^(\d{10}) 00000 n $/.exec(entries[id]);
      expect(m, `entry ${id}`).not.toBeNull();
      const offset = Number(m![1]);
      expect(pdf.slice(offset, offset + `${id} 0 obj`.length)).toBe(`${id} 0 obj`);
    }
    expect(pdf).toContain(`/Size ${size} `);
  });

  it("encodes Danish letters and cp1252 extras as single bytes", () => {
    const pdf = render([{ kind: "text", text: "æøå ÆØÅ € – •" }]);
    expect(pdf).toContain("(\xe6\xf8\xe5 \xc6\xd8\xc5 \x80 \x96 \x95) Tj");
    expect(pdf).toContain("/Encoding /WinAnsiEncoding");
  });

  it("replaces characters outside cp1252 with ?", () => {
    const pdf = render([{ kind: "text", text: "a→b 😀" }]);
    expect(pdf).toContain("(a?b ?) Tj");
  });

  it("paginates a long table and numbers the pages", () => {
    const rows = Array.from({ length: 200 }, (_, i) => [`Linje ${i}`, `${i},00 kr.`]);
    const pdf = render(
      [{ kind: "table", columns: [{ label: "Tekst", width: 300 }, { label: "Beløb", width: 100, align: "right" }], rows, footer: ["I alt", "x"] }],
      "Bagscenen",
    );
    const pages = pageCount(pdf);
    expect(pages).toBeGreaterThan(1);
    expect(pdf).toContain(`(Side 2 af ${pages}) Tj`);
    expect(pdf).toContain(`(Side ${pages} af ${pages}) Tj`);
    expect(pdf).toContain(`/Count ${pages} `);
    // Every row appears exactly once (no row split or duplicated across pages).
    for (const i of [0, 57, 199]) expect(pdf.split(`(Linje ${i}) Tj`).length).toBe(2);
  });

  it("escapes parentheses and backslashes in text and the title", () => {
    const pdf = asBinary(renderPdf([{ kind: "text", text: "a (b) c\\d" }], { title: "Rapport (test)" }));
    expect(pdf).toContain("(a \\(b\\) c\\\\d) Tj");
    expect(pdf).toContain("/Title (Rapport \\(test\\))");
  });

  it("writes a non-ASCII title as UTF-16", () => {
    const pdf = asBinary(renderPdf([], { title: "Å" }));
    expect(pdf).toContain("/Title <FEFF00C5>");
  });

  it("hard-breaks words longer than the line", () => {
    const pdf = render([{ kind: "text", text: `kort ${"W".repeat(300)} slut` }]);
    const lines = shownLines(pdf, 10);
    expect(lines.length).toBeGreaterThan(2);
    expect(lines.join("").replace(/ /g, "")).toBe(`kort${"W".repeat(300)}slut`);
    for (const line of lines) expect(measure(line, false, 10)).toBeLessThanOrEqual(CONTENT_WIDTH);
  });

  it("wraps on spaces and keeps explicit newlines", () => {
    const words = Array.from({ length: 80 }, (_, i) => `ord${i}`).join(" ");
    const lines = shownLines(render([{ kind: "text", text: `${words}\nny linje` }]), 10);
    expect(lines.length).toBeGreaterThan(2);
    expect(lines[lines.length - 1]).toBe("ny linje");
    for (const line of lines) {
      expect(measure(line, false, 10)).toBeLessThanOrEqual(CONTENT_WIDTH);
      expect(line).toMatch(/^\S.*\S$|^\S$/);
    }
  });
});

describe("measure", () => {
  it("uses the Helvetica AFM widths", () => {
    expect(measure("Hello", false, 1000)).toBe(722 + 556 + 222 + 222 + 556);
    expect(measure("Hello", true, 1000)).toBe(722 + 556 + 278 + 278 + 611);
    expect(measure("æøå", false, 10)).toBeCloseTo((889 + 611 + 556) / 100);
  });
});

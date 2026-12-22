import type { Figure, ToolResult } from "../farm/types";

/**
 * The model never writes a result itself. It writes a figure's id in double
 * braces, {{MWI-2-6/farms}}, and the server puts in the number and unit from
 * the tool that produced it. On the page that becomes a link the app turns into
 * a citation: [412,000 farms](#figure=MWI-2-6%2Ffarms).
 */
const TOKEN = /\{\{\s*([^{}]+?)\s*\}\}/g;
const NUMBER = /\d[\d,]*(?:\.\d+)?/g;
export const FIGURE_LINK = "#figure=";

const plain = (text: string) => text.replace(/,/g, "");

function numbersIn(text: string): string[] {
  return (text.match(NUMBER) ?? []).map((n) => String(Number(plain(n))));
}

export class FigureLog {
  readonly figures = new Map<string, Figure>();
  /** Numbers that are not results: what the person typed, tool inputs, names, method notes. */
  private readonly given = new Set<string>();
  /** Numbers a tool did return, in display form. Fine in chat, not in a brief. */
  private readonly returned = new Set<string>();

  addGiven(text: string) {
    for (const n of numbersIn(text)) this.given.add(n);
  }

  addResult(input: unknown, result: ToolResult) {
    this.addGiven(JSON.stringify(input ?? {}));
    for (const figure of result.figures) {
      this.figures.set(figure.id, figure);
      this.addGiven(figure.label);
      this.addGiven(figure.method);
      for (const n of numbersIn(figure.display)) this.returned.add(n);
    }
    for (const area of result.areas) this.addGiven(area.fullName);
    for (const note of result.notes) this.addGiven(note);
    for (const reason of result.reliability?.reasons ?? []) this.addGiven(reason);
    for (const row of result.table?.rows ?? [])
      for (const cell of row) for (const n of numbersIn(String(cell))) this.returned.add(n);
  }

  /** Figure ids used in a text that no tool returned. */
  unknownIds(text: string): string[] {
    return [...text.matchAll(TOKEN)].map((m) => m[1]).filter((id) => !this.figures.has(id));
  }

  /** Numbers in a text that came from nowhere. */
  unsourced(text: string, strict: boolean): string[] {
    const bare = text.replace(TOKEN, " ").replace(/^\s*\d+[.)]\s/gm, " ");
    return (bare.match(NUMBER) ?? []).filter((n) => {
      const value = String(Number(plain(n)));
      return !this.given.has(value) && (strict || !this.returned.has(value));
    });
  }

  /** Put figures in, and take out any number that has no source. */
  render(text: string): string {
    const bad = new Set(this.unsourced(text, false));
    const parts = text.split(/(\{\{[^{}]*\}\})/);
    return parts
      .map((part) => {
        const id = /^\{\{\s*([^{}]+?)\s*\}\}$/.exec(part)?.[1];
        if (id) {
          const figure = this.figures.get(id);
          return figure ? `[${figure.display}](${FIGURE_LINK}${encodeId(id)})` : "(figure not available)";
        }
        if (!bad.size) return part;
        return part.replace(NUMBER, (n, at: number) => {
          const listNumber = /^[.)]\s/.test(part.slice(at + n.length)) && /(^|\n)\s*$/.test(part.slice(0, at));
          return bad.has(n) && !listNumber ? "(number removed: no source)" : n;
        });
      })
      .join("");
  }

  used(texts: string[]): Figure[] {
    const ids = new Set(texts.flatMap((t) => [...t.matchAll(TOKEN)].map((m) => m[1])));
    return [...ids].flatMap((id) => this.figures.get(id) ?? []);
  }
}

const encodeId = (id: string) => encodeURIComponent(id).replace(/\(/g, "%28").replace(/\)/g, "%29");

export function figureIdFromLink(href: string | undefined): string | undefined {
  return href?.startsWith(FIGURE_LINK) ? decodeURIComponent(href.slice(FIGURE_LINK.length)) : undefined;
}

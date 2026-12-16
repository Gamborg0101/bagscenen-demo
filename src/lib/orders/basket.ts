// The guided list for ordering in the webshop: links to each product and how far the basket is.

/** The product's page in the webshop, or null when the catalog has no path for it. */
export function shopProductUrl(baseUrl: string, path: string | null | undefined): string | null {
  if (!path) return null;
  return `${baseUrl.replace(/\/+$/, "")}/${path.replace(/^\/+/, "")}`;
}

/** "3 af 7 lagt i kurven", or the closing reminder once every line is in. */
export function basketProgressText(done: number, total: number): string {
  if (total > 0 && done >= total) {
    return "Alt er i kurven. Gennemfør købet i webshoppen, og tjek pris, omkostningssted og leveringsadresse der.";
  }
  return `${done} af ${total} lagt i kurven`;
}

/** The text a reader gets from markup, including screen-reader-only text. */
export function readText(html: string) {
  return html
    .replace(/<!-- -->/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/\s+/g, ' ');
}

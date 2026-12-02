/** Offsets are UTF-16 code units; lines and columns are one-based. End is exclusive. */
export type DataAppSourcePosition = {
  offset: number;
  line: number;
  column: number;
};

const lineBreak = /\r\n|[\n\r\u2028\u2029]/g;

/** Resolve offsets to positions; lines are indexed once, on the first lookup. */
export function createLocator(
  text: string
): (offset: number) => DataAppSourcePosition {
  let lineStarts: number[] | undefined;
  return offset => {
    if (!lineStarts) {
      lineStarts = [0];
      for (const match of text.matchAll(lineBreak))
        lineStarts.push(match.index + match[0].length);
    }
    let low = 0;
    let high = lineStarts.length - 1;
    while (low < high) {
      const middle = (low + high + 1) >> 1;
      if (lineStarts[middle]! <= offset) low = middle;
      else high = middle - 1;
    }
    return { offset, line: low + 1, column: offset - lineStarts[low]! + 1 };
  };
}

/** The offset where the line containing `offset` starts. */
export function lineStart(text: string, offset: number): number {
  while (offset > 0 && !/[\n\r\u2028\u2029]/.test(text[offset - 1]!)) offset--;
  return offset;
}

/** The offset of the next token: whitespace and comments are skipped. */
export function skipTrivia(text: string, offset: number): number {
  while (offset < text.length) {
    if (/\s/.test(text[offset]!)) offset++;
    else if (text.startsWith('//', offset))
      offset = lineCommentEnd(text, offset);
    else if (text.startsWith('/*', offset))
      offset = blockCommentEnd(text, offset);
    else break;
  }
  return offset;
}

/**
 * The last comment that follows `offset` on the same line, such as the note after
 * a property or its comma. A line comment ends the line; a block comment may be
 * followed by more comments.
 */
export function lastTrailingComment(
  text: string,
  offset: number
): { end: number; line: boolean } | undefined {
  let comment: { end: number; line: boolean } | undefined;
  while (offset < text.length) {
    const character = text[offset]!;
    if (character === '\n' || character === '\r') break;
    if (/\s/.test(character)) offset++;
    else if (text.startsWith('//', offset)) {
      offset = lineCommentEnd(text, offset);
      comment = { end: offset, line: true };
    } else if (text.startsWith('/*', offset)) {
      offset = blockCommentEnd(text, offset);
      comment = { end: offset, line: false };
    } else break;
  }
  return comment;
}

function lineCommentEnd(text: string, offset: number): number {
  while (offset < text.length && !/[\n\r\u2028\u2029]/.test(text[offset]!))
    offset++;
  return offset;
}

function blockCommentEnd(text: string, offset: number): number {
  const end = text.indexOf('*/', offset + 2);
  return end < 0 ? text.length : end + 2;
}

/** Copies text, or rejects when the browser allows no way to. Some browsers and
 * desktop apps deny the Clipboard API to a sandboxed frame even when its host allows
 * it, but still let a click run the copy command. */
export async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch (cause) {
    if (!runCopyCommand(text)) throw cause;
  }
}

function runCopyCommand(text: string): boolean {
  let copied = false;
  function onCopy(event: ClipboardEvent) {
    if (!event.clipboardData) return;
    // Keeps a focused table cell from copying its own value instead.
    event.stopImmediatePropagation();
    event.preventDefault();
    event.clipboardData.setData('text/plain', text);
    copied = true;
  }
  document.addEventListener('copy', onCopy, { capture: true });
  try {
    // With nothing selected, WebKit copies the text but returns false. The event is
    // reliable, because browsers send it only when they allow the copy.
    document.execCommand('copy');
    return copied;
  } finally {
    document.removeEventListener('copy', onCopy, { capture: true });
  }
}

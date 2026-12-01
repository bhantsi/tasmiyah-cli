/**
 * Copy `text`; where the clipboard API is missing or refused (insecure
 * context, permissions), select `el`'s text so the visitor can press
 * Ctrl/⌘+C themselves.
 */
export async function copyText(text: string, el: HTMLElement): Promise<'copied' | 'selected'> {
  try {
    if (!navigator.clipboard) throw new Error('no clipboard API');
    await navigator.clipboard.writeText(text);
    return 'copied';
  } catch {
    const range = document.createRange();
    range.selectNodeContents(el);
    const sel = window.getSelection();
    sel?.removeAllRanges();
    sel?.addRange(range);
    return 'selected';
  }
}

/** Copies text, or returns false so that the caller can show it for copying by hand. */
export async function copyText(text: string, root: ShadowRoot): Promise<boolean> {
  try {
    // Missing on plain http pages, and some sites forbid it.
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return copyWithCommand(text, root);
  }
}

function copyWithCommand(text: string, root: ShadowRoot): boolean {
  const before = root.activeElement ?? document.activeElement;
  const field = document.createElement("textarea");
  field.value = text;
  field.style.cssText = "position:fixed;top:0;left:0;opacity:0";
  root.append(field);
  field.focus({ preventScroll: true });
  field.select();
  try {
    return document.execCommand("copy");
  } catch {
    return false;
  } finally {
    field.remove();
    if (before instanceof HTMLElement) before.focus({ preventScroll: true });
  }
}

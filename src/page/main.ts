// Injected on every click of the toolbar icon. The first run opens the ruler, the next closes it.
import { openRuler } from "./session.ts";

const page = globalThis as typeof globalThis & { layoutProofClose?: () => void };

if (page.layoutProofClose) page.layoutProofClose();
else {
  page.layoutProofClose = openRuler(() => {
    delete page.layoutProofClose;
  });
}

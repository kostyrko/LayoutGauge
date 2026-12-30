// Injected on every click of the toolbar icon. The first run opens the ruler, the next closes it.
import { openRuler } from "./session.ts";

const page = globalThis as typeof globalThis & { closeRuler?: () => void };

if (page.closeRuler) page.closeRuler();
else {
  page.closeRuler = openRuler(() => {
    delete page.closeRuler;
  });
}

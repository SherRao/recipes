import { test as base } from "@playwright/test";
import { INTRO_SEEN } from "../../src/home/intro";

export { expect, type Locator, type Page } from "@playwright/test";

/** Playwright's test, in a tab where the home page's intro has already played. intro.spec.ts tests the intro itself. */
export const test = base.extend({
    context: async ({ context }, provide) => {
        await context.addInitScript((key) => sessionStorage.setItem(key, "1"), INTRO_SEEN);
        await provide(context);
    },
});

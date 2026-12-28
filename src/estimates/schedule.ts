import { revalidateTag } from "next/cache";
import { after } from "next/server";
import { ESTIMATES_TAG } from ".";
import { runEstimates } from "./run";

/** Shows stored estimates on the next load. */
export const expireEstimates = () => revalidateTag(ESTIMATES_TAG, { expire: 0 });

/**
 * Estimates blank details once the response has been sent, so a save never waits for it and never fails because of it.
 * The route it's called from needs `maxDuration = 300`.
 */
export const scheduleEstimates = () =>
    after(async () => {
        try {
            await runEstimates({ onStored: expireEstimates });
        } catch (error) {
            console.error("estimates: the run after a save failed", error);
        }
    });

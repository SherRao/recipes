import { common } from "./en/common";
import { fill, plural } from "./template";

/** A non-breaking space, so a number and its unit never split across lines. */
export const NBSP = "\u00a0";

/** Minutes as a recipe would say them: "30 min", "1 hr", "1 hr 15 min", each number kept with its unit. */
export const formatMinutes = (minutes: number) => {
    if (minutes < 60) return fill(common.duration.minutes, { minutes });
    const hours = Math.floor(minutes / 60);
    const rest = minutes % 60;
    return rest ? fill(common.duration.hoursMinutes, { hours, minutes: rest }) : fill(common.duration.hours, { hours });
};

/** A cost tier as dollar signs. */
export const formatCost = (cost: 1 | 2 | 3) => "$".repeat(cost);

/** What a cost tier means, for screen readers. */
export const costLabel = (cost: 1 | 2 | 3) => common.costWords[cost - 1];

/** Hours, like "3 hours" or "1 hour", the number kept with its unit. */
export const formatHours = (hours: number) => fill(plural(hours, common.duration.spelledHours), { count: hours });

import { costLabel, formatCost, formatHours, formatMinutes } from "@/content/format";
import type { Details } from "@/content/types";

/** A dish's details, any of which a meal can leave blank. */
type Shown = Partial<Details>;

/** Time and cost, for the muted line above the title. */
export const Facts = ({ details }: { details: Shown }) => (
    <>
        {details.totalMinutes !== undefined && <span>{formatMinutes(details.totalMinutes)}</span>}
        {details.cost !== undefined && <Cost cost={details.cost} />}
    </>
);

/** True when the muted line above the title has a fact to show. */
export const hasFacts = (details: Shown) => details.totalMinutes !== undefined || details.cost !== undefined;

const Cost = ({ cost }: { cost: 1 | 2 | 3 }) => (
    <span>
        <span aria-hidden="true">{formatCost(cost)}</span>
        <span className="sr-only">{costLabel(cost)}</span>
    </span>
);

/**
 * The details the line above the title doesn't already say (it has time and cost), as one quiet line, or nothing when
 * they're all blank.
 */
export const DetailsLine = ({ details }: { details: Shown }) => {
    const items = [
        details.handsOnMinutes !== undefined && `${formatMinutes(details.handsOnMinutes)} hands-on`,
        details.travelsWell && "travels well",
        details.holdsHours !== undefined && `holds ${formatHours(details.holdsHours)}`,
    ].filter(Boolean);
    if (!items.length) return null;
    return (
        <p className="details">
            {items.map((item, i) => (
                <span key={i}>{item}</span>
            ))}
        </p>
    );
};

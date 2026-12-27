import { detailText, ESTIMATE_NOTE, type DetailText } from "@/estimates/detail-text";
import type { DetailField } from "@/estimates/effective";
import type { Details } from "@/content/types";

/** Details to show, and which of them are estimates. */
export type ShownDetails = { details: Partial<Details>; estimated: DetailField[] };

/** Words with something else to hear in their place, when they're signs. */
export const Spoken = ({ text, spoken }: DetailText) =>
    spoken ? (
        <>
            <span aria-hidden="true">{text}</span>
            <span className="sr-only">{spoken}</span>
        </>
    ) : (
        text
    );

/** One detail: "45 min", or "~45 min" for an estimate. Nothing when it's blank. */
export const Detail = ({ field, of }: { field: DetailField; of: ShownDetails }) => {
    const words = detailText(field, of);
    return (
        words && (
            <span>
                <Spoken {...words} />
            </span>
        )
    );
};

/** The line that explains "~", wherever one shows. */
export const EstimateNote = () => <p className="est-note">{ESTIMATE_NOTE}</p>;

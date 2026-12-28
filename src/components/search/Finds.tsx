import Link from "next/link";
import { Fragment } from "react";
import { EstimateNote, Spoken } from "@/components/dish/Detail";
import { PhotoCrop } from "@/components/dish/PhotoCrop";
import { typeset } from "@/content/typeset";
import type { Find } from "@/search/finds";

const SIZES = "(max-width: 860px) 50vw, 330px";
const PICK_SIZES = "(max-width: 860px) 100vw, 560px";

/** One line of details, with what the search asked for in ink on the pick. */
const Details = ({ find }: { find: Find }) => (
    <p className="dl">
        {find.details.map(({ key, text, spoken, hit }, i) => (
            <Fragment key={key}>
                {i > 0 && (
                    <>
                        <span className="sep" aria-hidden="true">
                            ·
                        </span>
                        <span className="sr-only">, </span>
                    </>
                )}
                <span className={hit ? "hit" : undefined}>
                    <Spoken text={text} spoken={spoken} />
                </span>
            </Fragment>
        ))}
    </p>
);

/**
 * Results as a grid of cards, in rank order, then what "~" means if one shows. With `pick`, the first is the answer's
 * pick and shows large.
 */
export const Finds = ({ finds, pick = false }: { finds: Find[]; pick?: boolean }) => (
    <>
        <ul className="finds">
            {finds.map((find, i) => {
                const large = pick && i === 0;
                // An answer's cards come under its line, an h2; matches while typing come straight under the page's h1.
                const Heading = pick ? "h3" : "h2";
                return (
                    <li key={find.id} className={large ? "find pick" : "find"}>
                        <div className="find-photo">
                            <PhotoCrop
                                photo={find.photo}
                                sizes={large ? PICK_SIZES : SIZES}
                                load={i < 5 ? "eager" : "lazy"}
                                decorative
                            />
                        </div>
                        <Heading className="find-name">
                            <Link href={find.href} prefetch={pick || undefined}>
                                {typeset(find.name)}
                                {find.version && <span className="find-v">, {find.version}</span>}
                            </Link>
                        </Heading>
                        <Details find={find} />
                    </li>
                );
            })}
        </ul>
        {finds.some((find) => find.details.some((d) => d.estimated)) && <EstimateNote />}
    </>
);

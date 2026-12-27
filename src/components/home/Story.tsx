import { IconArrowUp } from "@tabler/icons-react";
import { Fragment } from "react";
import { paragraphs } from "@/content/select";
import { typeset } from "@/content/typeset";
import { HomeLink } from "./HomeLink";
import { ScreenLink } from "./Screens";

/** The home page's second screen: why the site exists, in the owner's words, then their example asks. */
export const Story = ({ story, asks }: { story: string; asks: string[] }) => (
    <section className="about" id="story" aria-labelledby="story-h" tabIndex={-1}>
        <h2 id="story-h" className="sr-only">
            why this exists
        </h2>
        {paragraphs(story).map((text, i) => (
            <p key={i} className="big">
                {typeset(text)}
            </p>
        ))}
        {asks.length > 0 && (
            <p className="try">
                try{" "}
                {asks.map((ask, i) => (
                    <Fragment key={i}>
                        {i > 0 && (i === asks.length - 1 ? " or " : ", ")}
                        <HomeLink className="dotted" href={`/?${new URLSearchParams({ q: ask })}`} toTop>
                            {typeset(ask)}
                        </HomeLink>
                    </Fragment>
                ))}
            </p>
        )}
        <ScreenLink to="main" className="quiet to-top">
            back to top <IconArrowUp aria-hidden="true" size={16} stroke={1.5} />
        </ScreenLink>
    </section>
);

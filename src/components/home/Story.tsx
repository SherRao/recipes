import { IconArrowUp } from "@tabler/icons-react";
import { paragraphs } from "@/content/select";
import { typeset } from "@/content/typeset";
import { ScreenLink } from "./Screens";
import { common } from "@/content/en/common";
import { home } from "@/content/en/home";

/** The home page's second screen: why the site exists, in the owner's words, then a way back up. */
export const Story = ({ story }: { story: string }) => (
    <section className="about" id="story" aria-labelledby="story-h" tabIndex={-1}>
        <h2 id="story-h" className="sr-only">
            {common.whyThisExists}
        </h2>
        {paragraphs(story).map((text, i) => (
            <p key={i} className="big">
                {typeset(text)}
            </p>
        ))}
        <ScreenLink to="main" className="quiet to-top">
            {`${home.story.backToTop} `}
            <IconArrowUp aria-hidden="true" size={16} stroke={1.5} />
        </ScreenLink>
    </section>
);

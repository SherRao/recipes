"use client";

import Link from "next/link";
import { useHome } from "./HomeShell";

/**
 * A link to a search from the home page: the box follows it, whatever was typed. `toTop` opens its answer at the top.
 * `drops` marks one that removes the answer's nth filter, so focus has somewhere to go when the link is gone.
 */
export const HomeLink = ({
    toTop = false,
    drops,
    ...props
}: Omit<React.ComponentProps<typeof Link>, "onNavigate" | "scroll"> & { toTop?: boolean; drops?: number }) => {
    const { leave } = useHome();
    return <Link {...props} scroll={false} onNavigate={() => leave(toTop, drops)} />;
};

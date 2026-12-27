/** The loop's box and its corners' radius, in pixels. The path runs along the box's edge. */
export type LoopBox = { width: number; height: number; radius: number };

const clamp = (value: number, most: number) => Math.min(Math.max(value, 0), most);

/** Once round the path, in pixels. */
export const loopLength = ({ width, height, radius: r }: LoopBox) => 2 * (width + height - 4 * r + Math.PI * r);

/**
 * The point `turns` of the way round the path, clockwise from the top centre, measured from the box's centre. Equal
 * steps are equal distances, so dishes keep even gaps and an even pace. `.plate` in home.css places the still dishes by
 * the same walk, so the script starts exactly where the page was drawn: change both together.
 */
export const pointAt = (turns: number, box: LoopBox): [x: number, y: number] => {
    const { width, height, radius: r } = box;
    // Half a straight along the top, half one down the side, and a corner.
    const [a, b, q] = [width / 2 - r, height / 2 - r, (r * Math.PI) / 2];
    const s = (turns - Math.floor(turns)) * loopLength(box);
    const s2 = s - a - q - 2 * b;
    const s3 = s2 - q - 2 * a;
    const s4 = s3 - q - 2 * b;
    // How far round each corner.
    const [t1, t2, t3, t4] = [s - a, s2, s3, s4].map((d) => (r ? clamp(d / r, Math.PI / 2) : 0));
    return [
        Math.min(s, a) +
            r * (Math.sin(t1) - 1 + Math.cos(t2) - Math.sin(t3) + 1 - Math.cos(t4)) -
            clamp(s2 - q, 2 * a) +
            Math.max(0, s4 - q),
        -height / 2 +
            r * (1 - Math.cos(t1) + Math.sin(t2) - 1 + Math.cos(t3) - Math.sin(t4)) +
            clamp(s - a - q, 2 * b) -
            clamp(s3 - q, 2 * b),
    ];
};

/** An angle clockwise from straight up, 0 to 2π. */
const bearing = (x: number, y: number) => (Math.atan2(x, -y) + 2 * Math.PI) % (2 * Math.PI);

/** How far round the path, 0 to 1, the point in the direction of (x, y) from the centre is: where a drag is. */
export const turnsToward = (x: number, y: number, box: LoopBox) => {
    const target = bearing(x, y);
    // The bearing only grows along the path.
    let [low, high] = [0, 1];
    for (let i = 0; i < 24; i++) {
        const middle = (low + high) / 2;
        if (bearing(...pointAt(middle, box)) < target) low = middle;
        else high = middle;
    }
    return low;
};

/** Which of `count` dishes is nearest the top once the loop has turned by `turns`. */
export const topDish = (turns: number, count: number) => ((Math.round(-turns * count) % count) + count) % count;

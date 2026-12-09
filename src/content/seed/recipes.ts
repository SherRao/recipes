import type { Content, Ingredient, Recipe, Step } from "@/content/types";

/** An ingredient line. Only the keys given are set, so the fixture reads back from the store exactly as written. */
const ing = (
    id: string,
    item: string,
    { levels = [], ...rest }: Partial<Omit<Ingredient, "id" | "item" | "levels">> & { levels?: string[] } = {},
): Ingredient => ({ id, ...rest, item, levels });

const step = (text: string, ...levels: string[]): Step => ({ text, levels });

const HEALTHY = "richness:healthy";
const NORMAL = "richness:normal";
const FAT_ASS = "richness:fat-ass";
const SPICY = "heat:spicy";
const UNHINGED = "heat:unhinged";

const steak: Recipe = {
    slug: "pan-seared-steak",
    name: "Pan-seared steak",
    short: "steak",
    story: [
        "the dinner i make when i want someone to think i have my life together. cast iron, a hard sear, and the patience to let it rest. that's it. that's the whole trick.",
        "salt it way earlier than you think. overnight in the fridge, uncovered, is the move. the outside dries out, the crust gets stupid good, and you look like you planned ahead.",
        "healthy is a lean sirloin with barely any oil. normal is a striploin flipped every minute. fat-ass is a bone-in ribeye basted in butter until the kitchen smells like a steakhouse.",
    ].join("\n\n"),
    photo: {
        src: "/fixtures/steak.webp",
        alt: "A seared strip steak, sliced to show a pink middle, on a white plate.",
    },
    category: "bougie",
    alsoIn: ["crowd"],
    scales: ["richness"],
    details: { serves: 2, totalMinutes: 30, handsOnMinutes: 20, cost: 2 },
    ingredients: [
        ing("sirloin", "sirloin steaks", { quantity: 2, note: "about 8 oz each", levels: [HEALTHY] }),
        ing("striploin", "striploin steaks", { quantity: 2, note: "1¼ inches thick", levels: [NORMAL] }),
        ing("ribeye", "bone-in ribeye", { quantity: 1, note: "about 2 lb", levels: [FAT_ASS] }),
        ing("salt", "salt", { note: "to taste" }),
        ing("pepper", "black pepper", { note: "freshly ground" }),
        ing("olive-oil", "olive oil", { quantity: 1, unit: "tsp", levels: [HEALTHY] }),
        ing("oil", "oil", { quantity: 2, unit: "tbsp", note: "avocado or canola", levels: [NORMAL, FAT_ASS] }),
        ing("butter", "unsalted butter", { quantity: 6, unit: "tbsp", note: "yes, six", levels: [FAT_ASS] }),
        ing("garlic", "garlic", { quantity: 6, unit: "cloves", note: "smashed", levels: [FAT_ASS] }),
        ing("thyme", "thyme", { quantity: 5, unit: "sprigs", levels: [FAT_ASS] }),
        ing("rosemary", "rosemary", { quantity: 2, unit: "sprigs", levels: [FAT_ASS] }),
        ing("flaky-salt", "flaky salt", { note: "to finish" }),
    ],
    steps: [
        step(
            "Pat the steak bone dry and salt it hard on every side. Overnight uncovered in the fridge if you can, otherwise 45 minutes on the counter.",
        ),
        step("Get a cast-iron pan screaming hot, about 5 minutes. A little smoke is correct."),
        step(
            "Basic sear: rub the oil on the steaks, not the pan. Sear 3 minutes a side for medium-rare. Don't poke them.",
            HEALTHY,
        ),
        step(
            "Add the oil, lay the steaks in away from you, and flip every minute for 6 to 8 minutes, until the middle hits 125°F.",
            NORMAL,
        ),
        step(
            "Sear the ribeye in the oil 2 minutes a side, then stand it on its fat cap for 2 minutes so the fat renders.",
            FAT_ASS,
        ),
        step(
            "Drop to medium. Butter, garlic, thyme and rosemary in. When it foams, tilt the pan and baste the steak in the infused butter nonstop for 5 minutes.",
            FAT_ASS,
        ),
        step("Rest the steak on a board for 5 to 10 minutes. Do not wash the pan."),
        step("Slice against the grain, flaky salt, and eat it before anyone asks for a bite."),
    ],
    notes: [
        { level: HEALTHY, text: "lean cut, barely any oil. still a steak, not a punishment." },
        {
            level: FAT_ASS,
            text: "this is a bone-in ribeye basted in way too much garlic, thyme and rosemary butter. no regrets.",
        },
    ],
    overrides: [
        { level: HEALTHY, totalMinutes: 25, handsOnMinutes: 15 },
        { level: FAT_ASS, totalMinutes: 45, handsOnMinutes: 30, cost: 3 },
    ],
};

const mapoTofu: Recipe = {
    slug: "mapo-tofu",
    name: "Mapo tofu",
    story: [
        "this is what i make when i want to feel something. silky tofu, crispy little bits of pork, and a sauce that makes your mouth go numb in a way that's weirdly addictive.",
        "go to an asian grocery and get proper doubanjiang (the pixian kind) and whole sichuan peppercorns. the sad jar from the regular store makes sad mapo tofu, and you'll blame me.",
    ].join("\n\n"),
    photo: {
        src: "/fixtures/mapo-tofu.webp",
        alt: "Mapo tofu in a shallow bowl: cubes of tofu in a glossy red chili sauce with ground meat and scallions.",
        focus: { x: 42, y: 46 },
    },
    category: "mid",
    alsoIn: ["crowd"],
    scales: ["richness", "heat"],
    details: { serves: 2, totalMinutes: 30, handsOnMinutes: 25, cost: 1 },
    ingredients: [
        ing("tofu", "soft tofu", { quantity: 400, unit: "g", note: "cut into 1-inch cubes" }),
        ing("shiitake", "shiitake mushrooms", { quantity: 170, unit: "g", note: "finely chopped", levels: [HEALTHY] }),
        ing("pork", "ground pork", { quantity: 170, unit: "g", levels: [NORMAL] }),
        ing("fatty-pork", "ground pork", {
            quantity: 280,
            unit: "g",
            note: "the fattiest you can find",
            levels: [FAT_ASS],
        }),
        ing("oil", "neutral oil", { quantity: 1, unit: "tbsp", levels: [HEALTHY] }),
        ing("more-oil", "neutral oil", { quantity: 3, unit: "tbsp", levels: [NORMAL] }),
        ing("lard", "lard", {
            quantity: 3,
            unit: "tbsp",
            note: "or the bacon fat you've been hoarding",
            levels: [FAT_ASS],
        }),
        ing("doubanjiang", "doubanjiang", {
            quantity: 1,
            unit: "tbsp",
            note: "Pixian chili bean paste",
            levels: ["heat:mild"],
        }),
        ing("more-doubanjiang", "doubanjiang", {
            quantity: 2,
            unit: "tbsp",
            note: "Pixian chili bean paste",
            levels: [SPICY],
        }),
        ing("most-doubanjiang", "doubanjiang", {
            quantity: 3,
            unit: "tbsp",
            note: "Pixian chili bean paste",
            levels: [UNHINGED],
        }),
        ing("black-beans", "fermented black beans", { quantity: 1, unit: "tbsp", note: "rinsed and chopped" }),
        ing("garlic", "garlic", { quantity: 4, unit: "cloves", note: "minced" }),
        ing("ginger", "ginger", { quantity: 1, unit: "tbsp", note: "minced" }),
        ing("dried-chilies", "dried red chilies", { quantity: 8, note: "snipped", levels: [UNHINGED] }),
        ing("stock", "chicken stock", { quantity: 1, unit: "cup", note: "or water" }),
        ing("soy", "soy sauce", { quantity: 1, unit: "tbsp" }),
        ing("sugar", "sugar", { quantity: 1, unit: "tsp" }),
        ing("cornstarch", "cornstarch", { quantity: 1.5, unit: "tbsp", note: "stirred into twice as much water" }),
        ing("sichuan-pepper", "ground Sichuan peppercorn", { quantity: 1, unit: "tsp", note: "toasted first" }),
        ing("chili-crisp", "chili crisp", {
            quantity: 2,
            unit: "tbsp",
            note: "the oily crunchy bits",
            levels: [FAT_ASS, SPICY, UNHINGED],
        }),
        ing("chili-oil", "chili oil", { quantity: 1, unit: "tbsp", note: "to finish", levels: [SPICY] }),
        ing("more-chili-oil", "chili oil", {
            quantity: 3,
            unit: "tbsp",
            note: "to finish",
            levels: [NORMAL, FAT_ASS, UNHINGED],
        }),
        ing("chili-flakes", "chili flakes", {
            quantity: 2,
            unit: "tsp",
            note: "to finish, instead of oil",
            levels: [HEALTHY, UNHINGED],
        }),
        ing("scallions", "scallions", { quantity: 3, note: "sliced" }),
        ing("rice", "steamed rice", { note: "for serving" }),
    ],
    steps: [
        step(
            "Bring a pot of salted water to a bare simmer and slide the tofu in for 2 minutes. It firms up so it doesn't fall apart later.",
        ),
        step("Heat the oil in a wok over medium-high. Fry the mushrooms until browned, about 5 minutes.", HEALTHY),
        step(
            "Heat the oil in a wok over medium-high. Fry the pork, breaking it up, until crispy at the edges, 5 to 6 minutes.",
            NORMAL,
        ),
        step(
            "Melt the lard in a wok over medium-high. Fry the pork until it's deeply browned and crispy, 6 to 7 minutes. Don't rush this part.",
            FAT_ASS,
        ),
        step(
            "Toss in the dried chilies for 30 seconds, until they darken. Darker, not black. Black is bitter.",
            UNHINGED,
        ),
        step(
            "Medium-low. Fry the doubanjiang until the oil turns red, about a minute. Black beans, garlic and ginger for 30 seconds more.",
        ),
        step(
            "Stock, soy and sugar in, bring it to a simmer. Slide in the tofu and simmer 5 minutes. Shake the pan, don't stir.",
        ),
        step("Add the cornstarch slurry in three goes, shaking between each, until it's glossy and clings."),
        step("Stir the chili crisp through the sauce right at the end, so it stays crunchy.", FAT_ASS, SPICY, UNHINGED),
        step("Off the heat, hit it with the Sichuan pepper and scallions, then serve it over rice."),
        step("Spoon the chili oil (or flakes) over the top right before it goes on the table.", SPICY, UNHINGED),
    ],
    notes: [
        { level: HEALTHY, text: "mushrooms instead of pork. honestly still slaps." },
        { level: FAT_ASS, text: "lard. yes, really. it's why takeout tastes like takeout." },
        { level: "heat:mild", text: "mild still has a kick. doubanjiang isn't ketchup." },
        { level: SPICY, text: "where i usually land." },
        {
            level: UNHINGED,
            text: "have milk ready. wash your hands before you touch your eyes. or anything else.",
        },
    ],
    overrides: [{ level: FAT_ASS, totalMinutes: 35, cost: 2 }],
};

const ramen: Recipe = {
    slug: "fancy-shin-ramyun",
    name: "Shin ramyun, but fancy",
    story: [
        "a packet of shin ramyun is a starting point, not a personality. five extra minutes and three things from the fridge and it's a whole different meal.",
        "the trick is the egg. drop it in for the last minute and don't touch it, so it's jammy and not scrambled into the soup.",
    ].join("\n\n"),
    photo: {
        src: "/fixtures/ramen.webp",
        alt: "A white bowl of instant ramen in red broth with curly noodles and bits of greens, on a wooden table.",
    },
    category: "instant",
    alsoIn: [],
    scales: ["heat"],
    details: { serves: 1, totalMinutes: 10, handsOnMinutes: 10, cost: 1 },
    ingredients: [
        ing("ramyun", "Shin Ramyun", { quantity: 1, unit: "pack" }),
        ing("water", "water", { quantity: 2.25, unit: "cups" }),
        ing("half-packet", "the seasoning packet", { quantity: 0.5, note: "save the rest", levels: ["heat:mild"] }),
        ing("packet", "the seasoning packet", { quantity: 1, note: "all of it", levels: [SPICY, UNHINGED] }),
        ing("garlic", "garlic", { quantity: 2, quantityMax: 3, unit: "cloves", note: "grated" }),
        ing("butter", "butter", { quantity: 1, unit: "tbsp" }),
        ing("egg", "egg", { quantity: 1 }),
        ing("cheese", "American cheese", { quantity: 1, unit: "slice", note: "trust me" }),
        ing("gochugaru", "gochugaru", { quantity: 1, unit: "tsp", levels: [UNHINGED] }),
        ing("scallion", "scallion", { quantity: 1, note: "sliced" }),
    ],
    steps: [
        step("Bring the water to a boil with the garlic and the dried veg packet."),
        step("Stir in half the seasoning packet.", "heat:mild"),
        step("Stir in the whole seasoning packet.", SPICY),
        step("Stir in the whole seasoning packet and the gochugaru.", UNHINGED),
        step("Noodles in. Cook 3 minutes, pulling them up with chopsticks so they get springy."),
        step("Crack the egg in for the last minute. Don't stir it."),
        step("Off the heat, butter and cheese on top, scallion over everything. Eat it out of the pot, no shame."),
    ],
    notes: [
        { level: "heat:mild", text: "half the packet. still not baby food." },
        { level: UNHINGED, text: "the cheese is load-bearing here." },
    ],
    overrides: [],
};

const salad: Recipe = {
    slug: "cucumber-tomato-salad",
    name: "Cucumber and tomato salad",
    story: [
        'the stove stays cold. this is the salad i bring when someone says "just bring something" and i want them to ask for the recipe.',
        "salt the cucumbers first and let them sit. it sounds like a step you can skip. it's the only step that matters.",
    ].join("\n\n"),
    photo: {
        src: "/fixtures/cucumber-tomato-salad.webp",
        alt: "Sliced cucumbers in a creamy dill dressing on red and yellow tomato slices, with frisée, on a white plate.",
    },
    category: "no-cook",
    alsoIn: [],
    scales: [],
    details: { serves: 2, totalMinutes: 15, handsOnMinutes: 15, cost: 1, travelsWell: true, holdsHours: 3 },
    ingredients: [
        ing("cucumbers", "Persian cucumbers", { quantity: 3, note: "thinly sliced" }),
        ing("tomatoes", "heirloom tomatoes", { quantity: 2, note: "red and yellow if you can find them, sliced" }),
        ing("salt", "salt", { quantity: 1, unit: "tsp" }),
        ing("yogurt", "Greek yogurt", { quantity: 3, unit: "tbsp" }),
        ing("lemon", "lemon", { quantity: 0.5, note: "juiced" }),
        ing("dill", "dill", { quantity: 2, unit: "tbsp", note: "chopped" }),
        ing("frisee", "frisée", { note: "a handful" }),
        ing("pepper", "black pepper", { note: "to taste" }),
    ],
    steps: [
        step("Toss the cucumbers with the salt and leave them in a sieve for 10 minutes. Squeeze them dry."),
        step("Stir the yogurt, lemon, dill and pepper together, then fold the cucumbers through."),
        step("Lay the tomatoes on a plate, cucumbers on top, frisée on top of that."),
    ],
    notes: [],
    overrides: [],
};

const mash: Recipe = {
    slug: "restaurant-mash",
    name: "Restaurant mash",
    short: "mash",
    story: [
        "restaurant mash is a butter delivery system with some potato in it. that's not a joke, that's the recipe.",
        "rice or sieve the potatoes. do not put them in a blender unless you want wallpaper paste, and do not add cold butter to hot potatoes all at once. patience. a few cubes at a time.",
    ].join("\n\n"),
    photo: {
        src: "/fixtures/mash.webp",
        alt: "A bowl of smooth mashed potatoes with a pat of butter melting on top.",
    },
    category: "mid",
    alsoIn: ["bougie"],
    scales: ["richness"],
    details: { serves: 4, totalMinutes: 45, handsOnMinutes: 15, cost: 1, travelsWell: true, holdsHours: 1 },
    ingredients: [
        ing("potatoes", "Yukon gold potatoes", { quantity: 900, unit: "g", note: "peeled and cubed" }),
        ing("salt", "kosher salt", { quantity: 1, unit: "tbsp", note: "for the water" }),
        ing("a-little-butter", "unsalted butter", { quantity: 1, unit: "tbsp", levels: [HEALTHY] }),
        ing("butter", "unsalted butter", { quantity: 8, unit: "tbsp", note: "cold, cubed", levels: [NORMAL] }),
        ing("so-much-butter", "unsalted butter", {
            quantity: 16,
            unit: "tbsp",
            note: "cold, cubed, two whole sticks",
            levels: [FAT_ASS],
        }),
        ing("low-fat-milk", "2% milk", { quantity: 0.75, unit: "cup", note: "warm", levels: [HEALTHY] }),
        ing("milk", "whole milk", { quantity: 0.5, unit: "cup", note: "warm", levels: [NORMAL] }),
        ing("cream", "heavy cream", { quantity: 0.75, unit: "cup", note: "warm", levels: [FAT_ASS] }),
        ing("white-pepper", "white pepper", { note: "a pinch" }),
    ],
    steps: [
        step(
            "Potatoes into cold, well-salted water. Bring to a simmer and cook until a knife slides in, 15 to 20 minutes.",
        ),
        step("Drain and let them steam dry in the pot for 2 minutes."),
        step("Rice them, or push them through a sieve."),
        step("Sieve them a second time. Yes, really. This is the restaurant part.", FAT_ASS),
        step("Beat in the butter a few cubes at a time, then the warm dairy."),
        step("Season with salt and white pepper. Lid on, it holds for an hour."),
    ],
    notes: [
        { level: HEALTHY, text: "one spoon of butter and 2% milk. it's fine. it's mash." },
        { level: FAT_ASS, text: "two sticks of butter and cream. this is why restaurant mash tastes like that." },
    ],
    overrides: [{ level: FAT_ASS, cost: 2 }],
};

const smashedPotatoes: Recipe = {
    slug: "crispy-smashed-potatoes",
    name: "Crispy smashed potatoes",
    story: [
        "boiled, smashed flat, roasted until the edges shatter. make a double tray, because the first one disappears before it reaches the table.",
    ].join("\n\n"),
    photo: {
        src: "/fixtures/smashed-potatoes.webp",
        alt: "Golden smashed baby potatoes with crispy edges on a baking tray, sprinkled with herbs.",
    },
    category: "crowd",
    alsoIn: [],
    scales: [],
    details: { serves: 4, totalMinutes: 60, handsOnMinutes: 15, cost: 1, travelsWell: true, holdsHours: 2 },
    ingredients: [
        ing("baby-potatoes", "baby potatoes", { quantity: 700, unit: "g" }),
        ing("salt", "kosher salt", { quantity: 1, unit: "tbsp", note: "for the water" }),
        ing("olive-oil", "olive oil", { quantity: 3, unit: "tbsp" }),
        ing("garlic-powder", "garlic powder", { quantity: 1, unit: "tsp" }),
        ing("parsley", "flat-leaf parsley", { quantity: 0.25, unit: "bunch", note: "chopped" }),
    ],
    steps: [
        step("Boil the potatoes in salted water until tender, about 20 minutes. Drain and let them dry."),
        step("Smash each one flat with the bottom of a glass on an oiled tray."),
        step("Oil, garlic powder, salt. Roast at 450°F for 35 to 40 minutes."),
        step("Parsley on the way out."),
    ],
    notes: [],
    overrides: [],
};

const chimichurri: Recipe = {
    slug: "chimichurri",
    name: "Chimichurri",
    story: [
        "bright, herby, and it cuts right through anything fatty. no stove, just a knife and some patience while it sits.",
        "it's better the next day, so make it the night before and take the credit twice.",
    ].join("\n\n"),
    photo: {
        src: "/fixtures/chimichurri.webp",
        alt: "A small bowl of green chimichurri sauce, chopped parsley and garlic in olive oil.",
    },
    category: "no-cook",
    alsoIn: ["crowd"],
    scales: [],
    details: { serves: 4, totalMinutes: 30, handsOnMinutes: 10, cost: 1, travelsWell: true, holdsHours: 24 },
    ingredients: [
        ing("parsley", "flat-leaf parsley", { quantity: 1, unit: "bunch", note: "finely chopped" }),
        ing("oregano", "dried oregano", { quantity: 1, unit: "tsp" }),
        ing("garlic", "garlic", { quantity: 3, unit: "cloves", note: "minced" }),
        ing("vinegar", "red wine vinegar", { quantity: 3, unit: "tbsp" }),
        ing("olive-oil", "olive oil", { quantity: 0.5, unit: "cup" }),
        ing("chili-flakes", "chili flakes", { quantity: 0.5, unit: "tsp" }),
        ing("salt", "salt", { note: "a big pinch" }),
    ],
    steps: [
        step("Garlic, vinegar and a big pinch of salt in a bowl. Let it sit 5 minutes."),
        step("Stir in the parsley, oregano and chili, then the oil."),
        step("Let it sit at least 20 minutes. It only gets better."),
    ],
    notes: [],
    overrides: [],
};

const rice: Recipe = {
    slug: "plain-steamed-rice",
    name: "Plain steamed rice",
    short: "rice",
    story: [
        "not a vibe on its own, which is why it isn't in a category. it's here so other things can point at it.",
        "rinse it. every time. the water should run mostly clear before it goes in the pot.",
    ].join("\n\n"),
    photo: {
        src: "/fixtures/rice.webp",
        alt: "A bowl of plain white steamed rice.",
    },
    category: "",
    alsoIn: [],
    scales: [],
    details: { serves: 2 },
    ingredients: [
        ing("rice", "jasmine rice", { quantity: 1, unit: "cup" }),
        ing("water", "water", { quantity: 1.25, unit: "cups" }),
        ing("salt", "salt", { note: "a pinch" }),
    ],
    steps: [
        step("Rinse the rice until the water runs mostly clear."),
        step("Rice, water and salt to a boil, cover, then lowest heat for 15 minutes."),
        step("Off the heat, lid on, 10 more minutes. Fluff it."),
    ],
    notes: [],
    overrides: [],
};

const searedVeg: Recipe = {
    slug: "seared-mixed-veg",
    name: "Seared mixed veg",
    short: "seared veg",
    story: [
        "peppers, zucchini, onion and mushrooms in a ripping hot pan. the whole trick is not touching them.",
        "mushrooms go in first and alone, or they steam and go squeaky. nobody wants squeaky.",
    ].join("\n\n"),
    photo: {
        src: "/fixtures/seared-veg.webp",
        alt: "Seared zucchini, peppers and tomato on a white plate.",
        focus: { x: 58, y: 46 },
    },
    category: "",
    alsoIn: [],
    scales: [],
    details: { serves: 2, totalMinutes: 15, handsOnMinutes: 15, cost: 1 },
    ingredients: [
        ing("red-pepper", "red bell pepper", { quantity: 1, note: "in strips" }),
        ing("zucchini", "zucchini", { quantity: 1, note: "in half moons" }),
        ing("onion", "red onion", { quantity: 0.5, note: "in wedges" }),
        ing("mushrooms", "cremini mushrooms", { quantity: 225, unit: "g", note: "halved" }),
        ing("olive-oil", "olive oil", { quantity: 2, unit: "tbsp" }),
        ing("garlic", "garlic", { quantity: 2, unit: "cloves", note: "sliced" }),
        ing("salt", "kosher salt and black pepper", { note: "to taste" }),
    ],
    steps: [
        step("Get the pan hot with the oil. Mushrooms in first, alone, and leave them until browned."),
        step("Add the pepper, onion and zucchini. Toss once or twice, max."),
        step("Garlic for the last minute. Season and get it out."),
    ],
    notes: [],
    overrides: [],
};

const dijonSauce: Recipe = {
    slug: "dijon-worcestershire-pan-sauce",
    name: "Dijon-worcestershire pan sauce",
    short: "dijon sauce",
    story: [
        "the classic steakhouse sauce, made in the pan you already dirtied. the brown bits are the flavour, so don't you dare wash it.",
    ].join("\n\n"),
    photo: {
        src: "/fixtures/dijon-sauce.webp",
        alt: "A white ramekin of glossy brown pan sauce.",
        focus: { x: 50, y: 44 },
    },
    category: "",
    alsoIn: [],
    scales: [],
    details: { serves: 2, totalMinutes: 10, handsOnMinutes: 10, cost: 1 },
    ingredients: [
        ing("shallot", "shallot", { quantity: 1, note: "minced" }),
        ing("butter", "unsalted butter", { quantity: 2, unit: "tbsp" }),
        ing("stock", "beef stock", { quantity: 0.75, unit: "cup" }),
        ing("dijon", "dijon mustard", { quantity: 1, unit: "tbsp" }),
        ing("worcestershire", "worcestershire sauce", { quantity: 2, unit: "tsp" }),
        ing("cream", "heavy cream", { quantity: 2, unit: "tbsp" }),
    ],
    steps: [
        step("Medium heat. Half the butter and the shallot into the steak pan, 1 minute."),
        step("Stock in, scrape up every brown bit, reduce by half."),
        step("Whisk in the dijon, worcestershire and cream. Off the heat, swirl in the rest of the butter."),
    ],
    notes: [],
    overrides: [],
};

const soyButterSauce: Recipe = {
    slug: "soy-butter-pan-sauce",
    name: "Soy-butter pan sauce",
    short: "soy-butter sauce",
    story: ["salty, glossy, a little sweet. unreal on rice. five minutes and one pan."].join("\n\n"),
    photo: {
        src: "/fixtures/soy-butter-sauce.webp",
        alt: "A small glass bowl of dark soy-butter sauce.",
        focus: { x: 50, y: 52 },
    },
    category: "",
    alsoIn: [],
    scales: [],
    details: { serves: 2, totalMinutes: 5, handsOnMinutes: 5, cost: 1 },
    ingredients: [
        ing("butter", "unsalted butter", { quantity: 3, unit: "tbsp" }),
        ing("garlic", "garlic", { quantity: 3, unit: "cloves", note: "grated" }),
        ing("soy", "soy sauce", { quantity: 2, unit: "tbsp" }),
        ing("honey", "honey", { quantity: 1, unit: "tsp" }),
        ing("scallions", "scallions", { quantity: 2, note: "sliced" }),
    ],
    steps: [
        step("Low heat. Butter and garlic into the steak pan until it smells amazing, 1 minute."),
        step("Soy and honey in, bubble for 30 seconds until glossy."),
        step("Off the heat, scallions in, spoon it over everything."),
    ],
    notes: [],
    overrides: [],
};

const gochujangGlaze: Recipe = {
    slug: "gochujang-glaze",
    name: "Gochujang glaze",
    short: "gochujang glaze",
    story: ["sticky, spicy-sweet, and it goes on at the very end so it doesn't burn."].join("\n\n"),
    photo: {
        src: "/fixtures/gochujang-glaze.webp",
        alt: "Thick red gochujang glaze in a white dish.",
        focus: { x: 52, y: 52 },
    },
    category: "",
    alsoIn: [],
    scales: ["heat"],
    details: { serves: 2, totalMinutes: 5, handsOnMinutes: 5, cost: 1 },
    ingredients: [
        ing("gochujang", "gochujang", { quantity: 1, unit: "tbsp", levels: ["heat:mild"] }),
        ing("more-gochujang", "gochujang", { quantity: 2, unit: "tbsp", levels: [SPICY] }),
        ing("most-gochujang", "gochujang", { quantity: 3, unit: "tbsp", levels: [UNHINGED] }),
        ing("gochugaru", "gochugaru", { quantity: 1, unit: "tsp", levels: [UNHINGED] }),
        ing("honey", "honey", { quantity: 1, unit: "tbsp" }),
        ing("soy", "soy sauce", { quantity: 1, unit: "tbsp" }),
        ing("rice-vinegar", "rice vinegar", { quantity: 1, unit: "tsp" }),
        ing("sesame-oil", "sesame oil", { quantity: 1, unit: "tsp" }),
        ing("sesame", "sesame seeds", { quantity: 1, unit: "tsp" }),
    ],
    steps: [
        step("Whisk everything except the sesame seeds."),
        step("Warm it in the steak pan for 1 minute so it goes sticky."),
        step("Brush onto the sliced steak, sesame seeds on top."),
    ],
    notes: [
        { level: "heat:mild", text: "sweet first, heat second." },
        { level: UNHINGED, text: "extra gochujang and a spoon of gochugaru. you will sweat." },
    ],
    overrides: [],
};

/** In the order the categories list them. */
export const recipes: Content["recipes"] = {
    recipes: [
        steak,
        mapoTofu,
        ramen,
        salad,
        mash,
        smashedPotatoes,
        chimichurri,
        rice,
        searedVeg,
        dijonSauce,
        soyButterSauce,
        gochujangGlaze,
    ],
};

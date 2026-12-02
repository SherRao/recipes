import type { Content } from "@/content/types";

export const scales: Content["scales"] = {
    scales: [
        {
            id: "richness",
            name: "Richness",
            levels: [
                { id: "healthy", name: "Healthy", default: false },
                { id: "normal", name: "Normal", default: true },
                { id: "fat-ass", name: "Fat-ass", default: false },
            ],
        },
        {
            id: "heat",
            name: "Heat",
            levels: [
                { id: "mild", name: "Mild", default: true },
                { id: "spicy", name: "Spicy", default: false },
                { id: "unhinged", name: "Unhinged", default: false },
            ],
        },
    ],
};

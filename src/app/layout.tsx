import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
    title: "Recipes",
    description: "Things I cook, sorted by how I actually think about them.",
};

const RootLayout = ({ children }: Readonly<{ children: React.ReactNode }>) => (
    <html lang="en">
        <body>{children}</body>
    </html>
);

export default RootLayout;

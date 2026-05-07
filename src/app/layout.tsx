import type { Metadata } from "next";
// @ts-ignore
import "./global.css";

export const metadata: Metadata = {
    title: "QueryMind — Natural Language to SQL",
    description: "Ask questions about your database in plain English",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
    return (
        <html lang="en">
            <body>{children}</body>
        </html>
    );
}

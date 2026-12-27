import "@fontsource-variable/bricolage-grotesque";
import "@fontsource-variable/figtree";
import "./globals.css";
import type { Metadata, Viewport } from "next";

export const metadata: Metadata = {
  title: { default: "Kindred", template: "%s · Kindred" },
  description: "A small social network that reads a message the way the other person would, before it is posted.",
};

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#edf2f0" },
    { media: "(prefers-color-scheme: dark)", color: "#0e1513" },
  ],
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    // Browser extensions add attributes to this tag before React loads. This covers only the tag itself.
    <html lang="en" suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}

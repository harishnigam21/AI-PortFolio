import type { Metadata } from "next";
import type { ReactNode } from "react";
import { list } from "../assets/myFunc/navlist";
import { themeStorageKey } from "../theme";
import "../index.css";

const restoreTheme = `try {
  const theme = localStorage.getItem(${JSON.stringify(themeStorageKey)});
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
} catch {}`;

const deferInitialSection = `try {
  const hash = window.location.hash;
  if (window.location.pathname === "/" && ${JSON.stringify(list.map(({ path }) => path))}.includes(hash)) {
    // Defer the browser's fragment jump until the streamed homepage is ready.
    window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    document.documentElement.dataset.initialSection = hash;
  }
} catch {}`;

export const metadata: Metadata = {
  title: "Harish Nigam - Full Stack Developer",
  description: "Hello, I am Harish Nigam, a passionate Full Stack Developer.",
  icons: { icon: "/favicon.png" },
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: restoreTheme }} />
        <script dangerouslySetInnerHTML={{ __html: deferInitialSection }} />
      </head>
      <body>{children}</body>
    </html>
  );
}

import type { Metadata } from "next";
import type { ReactNode } from "react";
import { themeStorageKey } from "../theme";
import "../index.css";

const restoreTheme = `try {
  const theme = localStorage.getItem(${JSON.stringify(themeStorageKey)});
  if (theme === "light" || theme === "dark") document.documentElement.dataset.theme = theme;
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
      </head>
      <body>{children}</body>
    </html>
  );
}

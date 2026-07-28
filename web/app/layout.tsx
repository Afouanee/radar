import type { Metadata } from "next";
import Link from "next/link";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Radar - veille candidature",
  description: "Offres notees par un agent LLM, avec le cout et la latence de chaque etape.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html
      lang="fr"
      className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-neutral-50 text-neutral-900 dark:bg-neutral-950 dark:text-neutral-100">
        <header className="border-b border-neutral-200 dark:border-neutral-800">
          <nav className="mx-auto flex max-w-5xl items-baseline gap-6 px-6 py-4">
            <Link href="/" className="text-lg font-semibold tracking-tight">
              Radar
            </Link>
            <Link href="/" className="text-sm text-neutral-600 hover:underline dark:text-neutral-400">
              Offres
            </Link>
            <Link
              href="/observabilite"
              className="text-sm text-neutral-600 hover:underline dark:text-neutral-400"
            >
              Observabilite
            </Link>
          </nav>
        </header>
        <main className="mx-auto w-full max-w-5xl flex-1 px-6 py-8">{children}</main>
      </body>
    </html>
  );
}

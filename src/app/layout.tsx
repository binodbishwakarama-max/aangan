import type { Metadata } from "next";
import {
  JetBrains_Mono,
  Newsreader,
  Noto_Sans_Bengali,
  Noto_Sans_Devanagari,
  Noto_Sans_Tamil,
  Plus_Jakarta_Sans,
  Tiro_Bangla,
  Tiro_Devanagari_Hindi,
  Tiro_Tamil,
} from "next/font/google";
import "./globals.css";

const newsreader = Newsreader({
  subsets: ["latin"],
  variable: "--font-newsreader",
  display: "swap",
});
const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-jakarta",
  display: "swap",
});
const mono = JetBrains_Mono({
  subsets: ["latin"],
  variable: "--font-mono",
  display: "swap",
});
const tiroHindi = Tiro_Devanagari_Hindi({
  weight: "400",
  subsets: ["devanagari"],
  variable: "--font-tiro-hi",
  display: "swap",
});
const notoHindi = Noto_Sans_Devanagari({
  weight: ["400", "600", "700"],
  subsets: ["devanagari"],
  variable: "--font-noto-hi",
  display: "swap",
});
const tiroTamil = Tiro_Tamil({
  weight: "400",
  subsets: ["tamil"],
  variable: "--font-tiro-ta",
  display: "swap",
});
const notoTamil = Noto_Sans_Tamil({
  weight: ["400", "600", "700"],
  subsets: ["tamil"],
  variable: "--font-noto-ta",
  display: "swap",
});
const tiroBangla = Tiro_Bangla({
  weight: "400",
  subsets: ["bengali"],
  variable: "--font-tiro-bn",
  display: "swap",
});
const notoBangla = Noto_Sans_Bengali({
  weight: ["400", "600", "700"],
  subsets: ["bengali"],
  variable: "--font-noto-bn",
  display: "swap",
});

export const metadata: Metadata = {
  title: "Aangan (आँगन) — Indian Family Call Companion & Living Heirloom Bridge",
  description:
    "Multilingual, voice-first family call companion powered by all 6 Sarvam AI engines. Turn parents' regional voice notes and handwritten recipes into living heirlooms and Beyond 'Khana Khaya?' Call Sparks.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={[
        newsreader.variable,
        jakarta.variable,
        mono.variable,
        tiroHindi.variable,
        notoHindi.variable,
        tiroTamil.variable,
        notoTamil.variable,
        tiroBangla.variable,
        notoBangla.variable,
      ].join(" ")}
    >
      <body className="min-h-screen antialiased selection:bg-[#FDF4DF] selection:text-[#1A2238]">
        {children}
      </body>
    </html>
  );
}

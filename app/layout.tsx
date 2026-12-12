import type { Metadata } from "next";
import { Plus_Jakarta_Sans, Inter, JetBrains_Mono, Noto_Sans_Devanagari, Noto_Sans_Gujarati } from "next/font/google";
import "./globals.css";
import { AppProvider } from "@/lib/context/AppContext";
import { TopProgressBar } from "@/components/ui/TopProgressBar";
import { LanguageProvider } from "@/lib/i18n/LanguageContext";
import { ReloadSplashScreen } from "@/components/ui/ReloadSplashScreen";
import { CopilotRootMount } from "@/components/ai/CopilotRootMount";
import { SafeToaster } from "@/components/common/SafeToaster";

const plusJakarta = Plus_Jakarta_Sans({
  variable: "--font-plus-jakarta",
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  display: "swap",
});

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  variable: "--font-jetbrains-mono",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const notoDevanagari = Noto_Sans_Devanagari({
  variable: "--font-devanagari",
  subsets: ["devanagari"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

const notoGujarati = Noto_Sans_Gujarati({
  variable: "--font-gujarati",
  subsets: ["gujarati"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
});

export const metadata: Metadata = {
  title: "Yantrashri Smart GST Billing, Inventory & POS",
  description: "Enterprise POS, GST Tax Invoices, Multi-Godown Inventory & Khata Ledger by Yantrashri Technologies.",
  icons: {
    icon: "/favicon.ico",
    shortcut: "/favicon-32x32.png",
    apple: "/apple-touch-icon.png",
  },
  manifest: "/site.webmanifest",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="en"
      className={`${plusJakarta.variable} ${inter.variable} ${jetbrainsMono.variable} ${notoDevanagari.variable} ${notoGujarati.variable} h-full antialiased`}
    >
      <body className="min-h-full flex flex-col font-sans bg-[#FAF8F5] text-[#222222] selection:bg-[#A66A35] selection:text-white">
        <AppProvider>
          <TopProgressBar />
          <ReloadSplashScreen />
          <LanguageProvider>
            {children}
            <CopilotRootMount />
            <SafeToaster />
          </LanguageProvider>
        </AppProvider>
      </body>
    </html>
  );
}

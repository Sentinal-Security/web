import type { Metadata } from "next";
import Script from "next/script";
import { Geist, Geist_Mono, Orbitron } from "next/font/google";
import BackendGuard from "@/components/BackendGuard";
import { ThemeProvider } from "@/components/ThemeProvider";
import "./globals.css";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const orbitron = Orbitron({
  variable: "--font-orbitron",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "Sentinel Security | Identity, Device & Access Management",
  description: "Comprehensive access security strategies for an integrated future.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="dark"
      suppressHydrationWarning
      className={`${geistSans.variable} ${geistMono.variable} ${orbitron.variable} dark h-full antialiased`}
    >
      <body className="min-h-full flex flex-col bg-surface-page text-ink-primary transition-colors">
        <ThemeProvider>
          <BackendGuard>{children}</BackendGuard>
        </ThemeProvider>
        <Script id="mautic-tracking" strategy="afterInteractive">
          {`(function(w,d,t,u,n,a,m){w['MauticTrackingObject']=n;w[n]=w[n]||function(){(w[n].q=w[n].q||[]).push(arguments)},a=d.createElement(t),m=d.getElementsByTagName(t)[0];a.async=1;a.src=u;m.parentNode.insertBefore(a,m)})(window,document,'script','https://mautic-production-c4f3b0d0.up.railway.app/mtc.js','mt');mt('send','pageview');`}
        </Script>
      </body>
    </html>
  );
}

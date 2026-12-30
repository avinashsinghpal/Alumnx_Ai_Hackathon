import { Geist, Geist_Mono } from "next/font/google";
import { RouteProgress } from "@/components/RouteProgress";
import { OfflineBanner } from "@/components/OfflineBanner";
import "./globals.css";

const geistSans = Geist({
  subsets: ["latin"],
  variable: "--font-geist-sans",
});

const geistMono = Geist_Mono({
  subsets: ["latin"],
  variable: "--font-geist-mono",
});

export const metadata = {
  title: "Alumnx AI Assistant",
  description: "Official AI Assistant and Career Companion for Alumnx AI Labs.",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} dark`}>
      <body className="min-h-screen antialiased selection:bg-blue-500/30">
        <RouteProgress />
        {children}
        <OfflineBanner />
      </body>
    </html>
  );
}

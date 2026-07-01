import type { Metadata } from "next";
import { Geist, Geist_Mono, JetBrains_Mono } from "next/font/google";
import "./globals.css";
import { Toaster } from "@/components/ui/toaster";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";

const geistSans = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

const jetbrains = JetBrains_Mono({
  variable: "--font-jetbrains",
  subsets: ["latin"],
});

export const metadata: Metadata = {
  title: "SentinelOS — The Operating System for Application Security",
  description:
    "SentinelOS is the Bootstrap of Cybersecurity. Secure any application with a single SDK and an enterprise-grade AI security infrastructure: code review, threat intelligence, AI pentesting, secret detection, and autonomous security agents.",
  keywords: [
    "SentinelOS",
    "cybersecurity",
    "security SDK",
    "AI security",
    "threat intelligence",
    "penetration testing",
    "secret detection",
    "AppSec",
    "DevSecOps",
  ],
  authors: [{ name: "SentinelOS" }],
  icons: {
    icon: "https://z-cdn.chatglm.cn/z-ai/static/logo.svg",
  },
  openGraph: {
    title: "SentinelOS — The Operating System for Application Security",
    description:
      "The Bootstrap of Cybersecurity. One SDK. Enterprise-grade AI security infrastructure.",
    siteName: "SentinelOS",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "SentinelOS",
    description: "The Bootstrap of Cybersecurity. One SDK. Total application security.",
  },
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className="dark" suppressHydrationWarning>
      <body
        className={`${geistSans.variable} ${geistMono.variable} ${jetbrains.variable} antialiased bg-background text-foreground`}
      >
        {children}
        <Toaster />
        <SonnerToaster position="top-right" theme="dark" />
      </body>
    </html>
  );
}

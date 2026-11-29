// src/app/layout.tsx
import type { Metadata } from "next";
import { Inter, Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/Sidebar";
import { MobileHeader } from "@/components/MobileHeader";
import { Toaster } from "@/components/ui/sonner";

// Add this line to disable caching for the layout
export const dynamic = 'force-dynamic';

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500", "600", "700", "800"],
  variable: "--font-jakarta",
  display: "swap",
});

export const metadata: Metadata = {
  title: "DCS Project Management",
  description: "Project management workspace for UPH DCS production.",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en" className={`${inter.variable} ${plusJakartaSans.variable}`}>
      <body className="font-sans antialiased text-slate-900">
        {/* `app-shell` / `app-scroll` are print hooks, not styling. The shell is a fixed-
            height flex layout with its own scroll container — right for a screen, but on
            paper it clips the document to one viewport and prints the scrollbar track with
            it. globals.css unwinds both under @media print. */}
        <div className="app-shell relative flex h-screen overflow-hidden bg-[#edf1f7]">
          <Sidebar /> {/* Desktop Sidebar (hidden on mobile) */}
          <div className="app-scroll flex h-full w-full flex-1 flex-col overflow-y-auto">
            {/* In flow rather than floating, and inside the scroll container so `sticky`
                resolves against it. */}
            <MobileHeader />
            <main className="flex-1 bg-[#edf1f7]">{children}</main>
          </div>
        </div>
        <div className="print:hidden">
          <Toaster />
        </div>
      </body>
    </html>
  );
}
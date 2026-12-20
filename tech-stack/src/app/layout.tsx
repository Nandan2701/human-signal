import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Human Signal",
  description:
    "Compare variations side by side and capture real human preference.",
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  themeColor: "#faf9f6",
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-[#faf9f6] text-[#141413] selection:bg-[#fff2ec] selection:text-[#ff5a1f]">
        {children}
      </body>
    </html>
  );
}

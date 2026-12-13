import type { Metadata } from "next";
import "./globals.css";
import { Providers } from "@/components/providers";

export const metadata: Metadata = {
  title: { default: "Scientific Instruments BMS (Demo)", template: "%s · Scientific Instruments BMS (Demo)" },
  description: "Demo: tender, procurement, sales and financial management for a medical equipment supplier.",
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}

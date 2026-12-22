import type { Metadata } from "next";
import { Noto_Sans, Noto_Serif } from "next/font/google";
import { TooltipProvider } from "@/components/ui/tooltip";
import "./globals.css";

const notoSans = Noto_Sans({ variable: "--font-noto-sans", subsets: ["latin", "latin-ext"] });
const notoSerif = Noto_Serif({ variable: "--font-noto-serif", subsets: ["latin", "latin-ext"] });

export const metadata: Metadata = {
  title: { default: "Farm Size Assistant", template: "%s | Farm Size Assistant" },
  description:
    "Ask how many farms there are in sub-Saharan Africa, how large they are and where they lie. Every figure links to its source.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en" className={`${notoSans.variable} ${notoSerif.variable} antialiased`}>
      <body>
        <TooltipProvider>{children}</TooltipProvider>
      </body>
    </html>
  );
}

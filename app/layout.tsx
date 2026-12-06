import type { Metadata } from "next";
import { Inter } from "next/font/google";
import { Toaster } from "sonner";
import { AuthNoticeToaster } from "@/components/auth/AuthNoticeToaster";
import "./globals.css";

const inter = Inter({ subsets: ["latin"] });

export const metadata: Metadata = {
  title: "Pixeocommerce — Your ultimate merchant command center",
  description: "The ultimate merchant command center for scaling your commerce empire.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" suppressHydrationWarning>
      <body className={inter.className} suppressHydrationWarning>
        {children}
        <Toaster
          position="top-center"
          offset={16}
          mobileOffset={16}
          duration={3500}
          richColors
        />
        <AuthNoticeToaster />
      </body>
    </html>
  );
}

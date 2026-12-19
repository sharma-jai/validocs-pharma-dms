import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "ValiDocs eDMS — 21 CFR Part 11 Pharmaceutical Document Management",
  description:
    "Demo-ready GMP & 21 CFR Part 11 Compliant Document Management System for Pharmaceutical Manufacturing and Life Sciences.",
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-slate-50 text-slate-900">{children}</body>
    </html>
  );
}

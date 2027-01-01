import type { Metadata, Viewport } from "next";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "단어 시험지", template: "%s" },
  description: "단어장을 올리면 시험지를 만들어 인쇄하는 서비스",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "단어 시험지" },
};

export const viewport: Viewport = { themeColor: "#1f4d3f" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <header className="site-header no-print">
          <Link href="/" className="brand">단어 시험지</Link>
          <Link href="/settings">설정</Link>
        </header>
        <main>{children}</main>
      </body>
    </html>
  );
}

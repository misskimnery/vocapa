import type { Metadata, Viewport } from "next";
import { Noto_Serif_KR, Source_Serif_4 } from "next/font/google";
import Link from "next/link";
import type { ReactNode } from "react";
import "./globals.css";

// 시험지에 쓰는 글꼴. 기기에 깔린 글꼴과 상관없이 똑같이 인쇄되게 한다.
const serif = Source_Serif_4({ subsets: ["latin"], style: ["normal", "italic"], variable: "--serif" });
const serifKr = Noto_Serif_KR({ weight: ["400", "600", "700"], preload: false, variable: "--serif-kr" });

export const metadata: Metadata = {
  title: { default: "단어 시험지", template: "%s" },
  description: "단어장을 올리면 시험지를 만들어 인쇄하는 서비스",
  robots: { index: false, follow: false },
  appleWebApp: { capable: true, title: "단어 시험지" },
};

export const viewport: Viewport = { themeColor: "#1d4669" };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko" className={`${serif.variable} ${serifKr.variable}`}>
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

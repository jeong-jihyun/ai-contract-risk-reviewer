import type { Metadata, Viewport } from "next";
import Link from "next/link";
import BottomNav from "@/components/BottomNav";
import SwRegister from "@/components/SwRegister";
import "./globals.css";
import "./ui.css";

export const metadata: Metadata = {
  title: "ClearClause · 계약서 주의 조항 검토",
  description: "계약서에서 놓치기 쉬운 주의 문구를 쉬운 말과 확인 질문으로 정리하는 검토 보조 도구 (법률 자문 아님)",
  appleWebApp: { capable: true, title: "ClearClause", statusBarStyle: "default" },
  icons: { apple: "/icons/apple-touch-icon.png" },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  viewportFit: "cover",
  themeColor: "#f5f7fb",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="ko">
      <head>
        <link
          rel="stylesheet"
          href="https://cdn.jsdelivr.net/gh/orioncactus/pretendard@v1.3.9/dist/web/variable/pretendardvariable-dynamic-subset.min.css"
        />
      </head>
      <body>
        <div className="app">
          <header className="appbar">
            <Link href="/" className="brand" aria-label="ClearClause 홈">
              <span className="logo" aria-hidden>C</span> ClearClause
            </Link>
          </header>
          <main>{children}</main>
          <BottomNav />
          <SwRegister />
        </div>
      </body>
    </html>
  );
}

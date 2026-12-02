"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HomeIcon, ReviewIcon, HistoryIcon, SettingsIcon, FormsIcon } from "./Icons";

const TABS = [
  { href: "/", label: "홈", Icon: HomeIcon },
  { href: "/review", label: "검토", Icon: ReviewIcon },
  { href: "/forms", label: "양식", Icon: FormsIcon },
  { href: "/history", label: "기록", Icon: HistoryIcon },
  { href: "/settings", label: "설정", Icon: SettingsIcon },
];

export default function BottomNav() {
  const path = usePathname();
  return (
    <nav className="nav" aria-label="주요 메뉴">
      <Link href="/" className="nav-brand brand" aria-label="ClearClause 홈" tabIndex={-1}>
        <span className="logo" aria-hidden>C</span> ClearClause
      </Link>
      {TABS.map(({ href, label, Icon }) => {
        const active = href === "/" ? path === "/" : path.startsWith(href);
        return (
          <Link key={href} href={href} aria-current={active ? "page" : undefined}>
            <Icon />
            <span>{label}</span>
          </Link>
        );
      })}
    </nav>
  );
}

"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

// The sidebar's links; the current page is highlighted. Reads the URL, so the
// sidebar renders it inside <Suspense> with `path` unset as the fallback.
export function NavLinks() {
  return <NavList path={usePathname()} />;
}

export function NavList({ path = "" }: { path?: string }) {
  const item = "rounded-lg px-2.5 py-2.5 no-underline";
  const on = (active: boolean) => (active ? `${item} bg-line font-medium` : `${item} text-ink`);
  return (
    <div className="flex flex-col gap-0.5">
      <div className="px-2.5 pb-1.5 text-xs text-muted">Fieldnote · Growth</div>
      <Link href="/" className={on(path === "/" || path.startsWith("/experiments"))}>
        Experiments
      </Link>
      <Link href="/trust" className={on(path.startsWith("/trust"))}>
        Trust analytics
      </Link>
    </div>
  );
}

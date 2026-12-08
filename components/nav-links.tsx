import Link from "next/link";

// Every page so far belongs to Experiments; Trust analytics arrives in step 8.
export function NavLinks() {
  const item = "rounded-lg px-2.5 py-2.5 no-underline";
  return (
    <div className="flex flex-col gap-0.5">
      <div className="px-2.5 pb-1.5 text-xs text-muted">Fieldnote · Growth</div>
      <Link href="/" className={`${item} bg-line font-medium`}>
        Experiments
      </Link>
      <span className={`${item} text-muted`} title="Arrives in step 8">
        Trust analytics <span className="text-xs">(coming soon)</span>
      </span>
    </div>
  );
}

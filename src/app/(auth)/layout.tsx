import Image from "next/image";
import Link from "next/link";
import { Icon } from "@/components/icons";

const points = [
  ["Reviewed attendance registers", "clipboard"],
  ["Fee ledger with printable receipts", "wallet"],
  ["Verified parent-child links", "users"],
  ["Private files, audited actions", "shield"],
] as const;

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid min-h-dvh lg:grid-cols-[1fr_0.9fr]">
      <aside className="hidden flex-col justify-between bg-primary p-10 text-white lg:flex">
        <Link href="/" className="flex items-center gap-3">
          <span className="grid h-11 w-11 place-items-center rounded-lg bg-white/10">
            <Image
              src="/images/eduman-logo-symbol.png"
              alt=""
              width={32}
              height={32}
              className="h-8 w-8 object-contain"
            />
          </span>
          <span className="font-display text-3xl">
            EduMan<span className="text-accent-soft">.</span>
          </span>
        </Link>
        <div className="max-w-md">
          <h2 className="font-display text-4xl leading-tight">A calm workspace for the whole institute.</h2>
          <ul className="mt-7 space-y-3.5">
            {points.map(([label, icon]) => (
              <li key={label} className="flex items-center gap-3 text-sm text-white/85">
                <span className="grid h-8 w-8 place-items-center rounded bg-white/10">
                  <Icon name={icon} size={17} />
                </span>
                {label}
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-white/55">
          Institute data stays isolated. Student files are private. Sensitive actions are audited.
        </p>
      </aside>

      <main className="flex flex-col bg-canvas">
        <div className="flex items-center justify-between border-b border-line px-5 py-4 lg:hidden">
          <Link href="/" className="flex items-center gap-2">
            <Image src="/images/eduman-logo-symbol.png" alt="" width={30} height={30} className="h-8 w-8" />
            <span className="font-display text-2xl text-ink">EduMan.</span>
          </Link>
          <Link href="/" className="text-sm text-muted hover:text-ink">
            Home
          </Link>
        </div>
        <div className="flex flex-1 items-center justify-center px-5 py-10 sm:px-8">
          <div className="w-full max-w-md">{children}</div>
        </div>
      </main>
    </div>
  );
}

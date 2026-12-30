import Image from "next/image";
import Link from "next/link";
import { ThemeToggle } from "@/components/theme-toggle";
import { Icon } from "@/components/icons";

const points = [
  ["Reviewed attendance registers", "clipboard"],
  ["Fee ledger with printable receipts", "wallet"],
  ["Verified parent-child links", "users"],
  ["Private files, audited actions", "shield"],
] as const;

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative grid min-h-dvh lg:grid-cols-[1fr_0.9fr]">
      <div aria-hidden="true" className="app-ambient">
        <span className="ambient-a" />
        <span className="ambient-b" />
        <span className="ambient-c" />
      </div>
      <aside className="brand-panel relative z-10 hidden flex-col justify-between overflow-hidden p-10 lg:flex">
        <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-white/10 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-28 -left-20 h-80 w-80 rounded-full bg-emerald-300/15 blur-3xl" />
        <Link href="/" className="flex items-center gap-3">
          <span className="grid h-14 w-14 place-items-center rounded-2xl bg-white/12">
            <Image
              src="/images/eduman-logo-symbol.png"
              alt=""
              width={48}
              height={48}
              className="h-12 w-12 object-contain"
            />
          </span>
          <span className="font-display text-4xl tracking-tight">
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

      <main className="relative z-10 flex flex-col">
        <div className="glass mx-2 mt-2 flex items-center justify-between rounded-[2rem] px-4 py-3 lg:hidden">
          <Link href="/" className="flex items-center gap-2.5">
            <Image src="/images/eduman-logo-symbol.png" alt="" width={48} height={48} className="h-11 w-11 object-contain" />
            <span className="font-display text-3xl tracking-tight text-ink">EduMan.</span>
          </Link>
          <div className="flex items-center gap-2">
            <ThemeToggle compact />
            <Link href="/" className="text-sm text-muted hover:text-ink">
              Home
            </Link>
          </div>
        </div>
        <div className="flex flex-1 items-center justify-center px-4 py-8 sm:px-8">
          <div className="card card-static fade-up w-full max-w-md rounded-[2rem] p-5 sm:p-7">{children}</div>
        </div>
      </main>
    </div>
  );
}

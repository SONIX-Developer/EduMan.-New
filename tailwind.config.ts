import type { Config } from "tailwindcss";

// CSS-variable colours need color-mix to support Tailwind opacity modifiers
// such as `bg-surface/95` or `placeholder:text-muted/70`.
const token = (variable: string) =>
  ({ opacityValue }: { opacityValue?: string }) =>
    opacityValue === undefined
      ? `var(${variable})`
      : `color-mix(in srgb, var(${variable}) calc(${opacityValue} * 100%), transparent)`;

const config: Config = {
  darkMode: ["class"],
  content: ["./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        primary: token("--color-primary") as unknown as string,
        "primary-deep": token("--color-primary-deep") as unknown as string,
        "primary-soft": token("--color-primary-soft") as unknown as string,
        accent: token("--color-accent") as unknown as string,
        "accent-soft": token("--color-accent-soft") as unknown as string,
        canvas: token("--color-canvas") as unknown as string,
        surface: token("--color-surface") as unknown as string,
        "surface-2": token("--color-surface-2") as unknown as string,
        line: token("--color-border") as unknown as string,
        ink: token("--color-ink") as unknown as string,
        muted: token("--color-muted") as unknown as string,
        danger: token("--color-danger") as unknown as string,
        warning: token("--color-warning") as unknown as string,
        success: token("--color-success") as unknown as string,
      },
      fontFamily: {
        sans: ["var(--font-inter)", "system-ui", "sans-serif"],
        display: ["var(--font-calistoga)", "Georgia", "serif"],
        mono: ["var(--font-space-mono)", "ui-monospace", "monospace"],
      },
      borderRadius: {
        sm: "0.375rem",
        DEFAULT: "0.625rem",
        lg: "0.875rem",
        xl: "1.125rem",
      },
      boxShadow: {
        card: "0 1px 2px rgba(15, 23, 42, 0.06), 0 1px 3px rgba(15, 23, 42, 0.04)",
        pop: "0 12px 32px rgba(15, 23, 42, 0.14)",
      },
      keyframes: {
        "fade-in": { from: { opacity: "0", transform: "translateY(4px)" }, to: { opacity: "1", transform: "none" } },
      },
      animation: {
        "fade-in": "fade-in 160ms ease-out",
      },
    },
  },
  plugins: [],
};

export default config;

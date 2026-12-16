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
        // Platform system fonts: no download, no reflow, optical sizing built in.
        sans: [
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "Helvetica Neue",
          "Arial",
          "sans-serif",
        ],
        display: [
          "ui-rounded",
          "system-ui",
          "-apple-system",
          "BlinkMacSystemFont",
          "Segoe UI",
          "Roboto",
          "sans-serif",
        ],
        mono: ["ui-monospace", "SFMono-Regular", "Menlo", "Consolas", "monospace"],
      },
      borderRadius: {
        sm: "0.625rem",
        DEFAULT: "0.875rem",
        lg: "1rem",
        xl: "1.125rem",
        "2xl": "1.375rem",
        "3xl": "1.75rem",
        "4xl": "2.25rem",
      },
      boxShadow: {
        card: "var(--glass-shadow)",
        pop: "var(--pop-shadow)",
      },
      keyframes: {
        "fade-in": { from: { opacity: "0", transform: "translateY(0.25rem)" }, to: { opacity: "1", transform: "none" } },
        "fade-up": { from: { opacity: "0", transform: "translateY(0.5rem)" }, to: { opacity: "1", transform: "none" } },
        "pop-in": { from: { opacity: "0", transform: "translateY(0.5rem) scale(0.96)" }, to: { opacity: "1", transform: "none" } },
      },
      animation: {
        "fade-in": "fade-in 180ms ease-out both",
        "fade-up": "fade-up 320ms cubic-bezier(0.2, 0.8, 0.2, 1) both",
        "pop-in": "pop-in 240ms cubic-bezier(0.2, 0.9, 0.25, 1) both",
      },
    },
  },
  plugins: [],
};

export default config;

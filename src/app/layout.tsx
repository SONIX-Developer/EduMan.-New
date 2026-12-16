import type { Metadata, Viewport } from "next";
import { GlassSelects } from "@/components/glass-selects";
import { ServiceWorkerRegister } from "@/components/sw-register";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "EduMan — Manage Every Student", template: "%s · EduMan" },
  description:
    "EduMan is a secure, multi-tenant education management platform for schools, coaching centres and academies.",
  applicationName: "EduMan",
  manifest: "/manifest.webmanifest",
  icons: {
    icon: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
    apple: [{ url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" }],
  },
  appleWebApp: { capable: true, statusBarStyle: "default", title: "EduMan" },
  robots: { index: true, follow: true },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#204E72" },
    { media: "(prefers-color-scheme: dark)", color: "#121417" },
  ],
};

const themeScript = `(function(){try{var t=localStorage.getItem('eduman-theme');if(t==='dark'||(!t&&window.matchMedia('(prefers-color-scheme: dark)').matches)){document.documentElement.classList.add('dark')}}catch(e){}})();`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeScript }} />
      </head>
      <body className="min-h-dvh font-sans antialiased">
        {children}
        <GlassSelects />
        <ServiceWorkerRegister />
      </body>
    </html>
  );
}

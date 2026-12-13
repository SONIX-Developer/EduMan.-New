import type { Metadata } from "next";
import Link from "next/link";
import { Icon } from "@/components/icons";

export const metadata: Metadata = { title: "Privacy notice" };

export default function PrivacyPage() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-12 sm:px-6">
      <Link href="/" className="btn-ghost mb-6 -ml-2">
        <Icon name="arrow-right" size={16} className="rotate-180" />
        Back
      </Link>
      <h1 className="font-display text-3xl text-ink">Privacy notice</h1>
      <p className="mt-2 text-sm text-muted">
        Last updated: December 2026. This is a working notice for the EduMan application. It is not legal
        advice. An institute deploying EduMan should review its obligations under the Digital Personal Data
        Protection Act, 2023 before production use.
      </p>

      <div className="prose-eduman mt-8 space-y-6 text-sm text-ink">
        <section>
          <h2 className="text-base font-semibold">What EduMan stores</h2>
          <p className="mt-1 text-muted">
            Institute profile, staff and student records created by the institute, parent-child links,
            attendance, fees and receipts, academic content, messages and an audit log. Student data belongs
            to the institute that entered it. EduMan does not create student logins in this version.
          </p>
        </section>
        <section>
          <h2 className="text-base font-semibold">Why we store it</h2>
          <p className="mt-1 text-muted">
            To run the workflows an institute asks for: records, attendance, fees, communication and
            reporting. We do not use student data for advertising, profiling or training external AI models.
          </p>
        </section>
        <section>
          <h2 className="text-base font-semibold">Who can see it</h2>
          <p className="mt-1 text-muted">
            Access is checked on the server for every request. Institute data is scoped to that institute.
            Parents see only children with a staff-verified active link. Teachers see only assigned batches
            and subjects. Private files are served through authenticated routes.
          </p>
        </section>
        <section>
          <h2 className="text-base font-semibold">Retention and rights</h2>
          <p className="mt-1 text-muted">
            Institutes control their records. Requests for access, correction or erasure should go to the
            institute first. EduMan provides the tools for correction requests and institute scoping. Some
            records may need to be retained for legal or accounting reasons.
          </p>
        </section>
        <section>
          <h2 className="text-base font-semibold">Security</h2>
          <p className="mt-1 text-muted">
            Sessions are HTTP-only cookies. Passwords are hashed by Better Auth. Sensitive actions create
            audit events. Files are private and checked for type and size. No secret is sent to the browser.
          </p>
        </section>
        <section>
          <h2 className="text-base font-semibold">Contact</h2>
          <p className="mt-1 text-muted">
            Contact the institute administrator that invited you. Platform-level privacy questions can be
            sent through the institute support channel.
          </p>
        </section>
      </div>
    </div>
  );
}

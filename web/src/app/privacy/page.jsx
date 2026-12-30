import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata = {
  title: "Privacy Policy | Alumnx AI Labs",
};

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16 text-zinc-200">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to home</span>
      </Link>

      <h1 className="mt-6 text-3xl font-light text-white">Privacy Policy</h1>
      <p className="mt-2 text-xs text-zinc-400">Alumnx AI Labs · alumnx.com</p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-zinc-300">
        <section>
          <h2 className="text-base font-medium text-white">1. Data We Collect</h2>
          <p className="mt-2">
            When you register and use the assistant, we store your name, email address, hashed
            password, consent timestamps, conversation history, message feedback ratings, and model
            usage logs (token counts, estimated cost, and latency). We do not collect your physical
            location.
          </p>
        </section>

        <section>
          <h2 className="text-base font-medium text-white">2. Google Gemini Processing</h2>
          <p className="mt-2">
            Your chat messages and, when you explicitly consent before uploading, text extracted from
            your PDF or DOCX resume are sent to Google Gemini to generate responses, extract skills,
            and evaluate job matches. Uploaded resume files are parsed in memory and are never stored
            on disk or written to server logs.
          </p>
        </section>

        <section>
          <h2 className="text-base font-medium text-white">3. Admin Access</h2>
          <p className="mt-2">
            Authorized Alumnx AI Labs administrators can view conversation transcripts, feedback,
            sentiment metrics, and usage costs in the admin dashboard to monitor quality and
            manage system costs.
          </p>
        </section>

        <section>
          <h2 className="text-base font-medium text-white">4. Retention, Export, and Deletion</h2>
          <p className="mt-2">
            Your conversations remain saved across sessions until you delete them. From your{" "}
            <Link href="/account" className="text-blue-400 underline">
              Account page
            </Link>
            , you can export your data as JSON, delete all conversations, or permanently delete
            your account and associated records.
          </p>
        </section>

        <section>
          <h2 className="text-base font-medium text-white">5. Contact</h2>
          <p className="mt-2">
            For privacy questions, contact support@alumnx.com or +91 99490 14298 (5th Floor, CS
            Coworking Spaces, Whitefields, Kondapur, Hyderabad, Telangana 500084).
          </p>
        </section>
      </div>
    </main>
  );
}

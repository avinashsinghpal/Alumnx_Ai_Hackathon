import Link from "next/link";
import { ArrowLeft } from "lucide-react";

export const metadata = {
  title: "Terms and Conditions | Alumnx AI Labs",
};

export default function TermsPage() {
  return (
    <main className="mx-auto max-w-3xl px-6 py-16 text-zinc-200">
      <Link
        href="/"
        className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-white"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        <span>Back to home</span>
      </Link>

      <h1 className="mt-6 text-3xl font-light text-white">Terms and Conditions</h1>
      <p className="mt-2 text-xs text-zinc-400">Alumnx AI Labs · alumnx.com</p>

      <div className="mt-8 space-y-6 text-sm leading-relaxed text-zinc-300">
        <section>
          <h2 className="text-base font-medium text-white">1. Service Scope</h2>
          <p className="mt-2">
            The Alumnx AI Assistant provides informational responses based on the published Alumnx AI
            Labs knowledge base and assists users in discovering job listings from the Alumnx jobs
            portal.
          </p>
        </section>

        <section>
          <h2 className="text-base font-medium text-white">2. AI Accuracy Disclaimer</h2>
          <p className="mt-2">
            Responses are generated using Google Gemini. AI-generated answers, resume extractions,
            and job match explanations may contain inaccuracies or omissions. Always verify program
            fees, dates, and requirements with official Alumnx communications or by contacting{" "}
            <a href="mailto:support@alumnx.com" className="text-blue-400 underline">
              support@alumnx.com
            </a>
            .
          </p>
        </section>

        <section>
          <h2 className="text-base font-medium text-white">3. No Job Guarantee</h2>
          <p className="mt-2">
            Alumnx AI Labs does not guarantee job placement, interviews, or specific career
            outcomes. Job recommendations are informational matches based on portal listings.
          </p>
        </section>

        <section>
          <h2 className="text-base font-medium text-white">4. Acceptable Use</h2>
          <p className="mt-2">
            You agree not to misuse the service, attempt unauthorized access, upload malicious
            files, or submit automated high-volume traffic. Accounts are subject to daily usage
            caps.
          </p>
        </section>

        <section>
          <h2 className="text-base font-medium text-white">5. Contact</h2>
          <p className="mt-2">
            Alumnx AI Labs — 5th Floor, CS Coworking Spaces, Whitefields, Kondapur, Hyderabad,
            Telangana 500084 · Email: support@alumnx.com · Phone / WhatsApp: +91 99490 14298.
          </p>
        </section>
      </div>
    </main>
  );
}

"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowRight, ExternalLink, Mail, MapPin, Phone, Sparkles } from "lucide-react";
import { ShaderBackdrop } from "@/components/ShaderBackdrop";
import { GrainOverlay } from "@/components/GrainOverlay";
import { CustomCursor } from "@/components/CustomCursor";

const SECTIONS = [
  { id: "home", label: "Home" },
  { id: "programs", label: "Programs" },
  { id: "projects", label: "Projects" },
  { id: "about", label: "About" },
  { id: "contact", label: "Contact" },
];

const PROGRAMS = [
  {
    name: "AI FDE Accelerator (Standard)",
    audience: "Engineers with 1 to 8 years of experience",
    fee: "Rs. 20,060 incl. GST",
    detail: "6 weeks live (18 Jan - 26 Feb 2027), Mon-Fri 9-10 PM IST + Saturday AI Orchard Agent capstone.",
  },
  {
    name: "AI FDE Accelerator (Placement Support)",
    audience: "Engineers seeking placement training & referrals",
    fee: "Rs. 25,000 incl. GST",
    detail: "Includes mock interviews and Vijender's personal placement support for deserving candidates.",
  },
  {
    name: "Personalised AI Mentorship",
    audience: "CXOs, VPs & senior leaders (5 per cohort)",
    fee: "Rs. 1,25,000",
    detail: "One-on-one mentorship with Vijender, bespoke org AI roadmap, and 6 months priority support.",
  },
];

const PROJECTS = [
  {
    title: "WhatsApp Agent for a Pet Vet Clinic",
    domain: "Conversational Agents, Vision",
    summary: "Answers pet owner queries, accepts symptom photos, books appointments, and hands off to humans.",
  },
  {
    title: "Research Q&A over Hundreds of PDFs",
    domain: "Retrieval-Augmented Generation",
    summary: "Ingests research libraries, chunks passages, and provides grounded answers with retrieval evals.",
  },
  {
    title: "Algorithmic Trading Screening & Backtesting",
    domain: "Quantitative Finance",
    summary: "Screens stocks against momentum/mean-reversion rules and backtests historical performance.",
  },
  {
    title: "Capacitor Label Checking & Counting",
    domain: "Computer Vision & Hardware",
    summary: "Reads capacitor labels and counts units on a manufacturing conveyor belt in real time.",
  },
  {
    title: "Autonomous Solar Drone for Farm Yield",
    domain: "Computer Vision & Robotics",
    summary: "Surveys farms autonomously, detects crops, and estimates yield using solar endurance.",
  },
];

export default function LandingPage() {
  const scrollRef = useRef(null);
  const [currentSection, setCurrentSection] = useState(0);
  const [horizontalEnabled, setHorizontalEnabled] = useState(false);

  useEffect(() => {
    const updateMode = () => {
      const isDesktop = window.innerWidth >= 768;
      const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      setHorizontalEnabled(isDesktop && !reducedMotion);
    };
    updateMode();
    window.addEventListener("resize", updateMode);
    return () => window.removeEventListener("resize", updateMode);
  }, []);

  const scrollToSection = useCallback(
    (index) => {
      const clamped = Math.max(0, Math.min(SECTIONS.length - 1, index));
      setCurrentSection(clamped);
      if (horizontalEnabled && scrollRef.current) {
        const width = scrollRef.current.offsetWidth;
        scrollRef.current.scrollTo({ left: width * clamped, behavior: "smooth" });
      } else {
        const el = document.getElementById(SECTIONS[clamped].id);
        el?.scrollIntoView({ behavior: "smooth" });
      }
    },
    [horizontalEnabled]
  );

  useEffect(() => {
    if (!horizontalEnabled) return;

    const handleWheel = (e) => {
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && scrollRef.current) {
        e.preventDefault();
        scrollRef.current.scrollBy({ left: e.deltaY, behavior: "instant" });
        const width = scrollRef.current.offsetWidth;
        if (width > 0) {
          setCurrentSection(Math.round(scrollRef.current.scrollLeft / width));
        }
      }
    };

    const handleKeyDown = (e) => {
      if (e.key === "ArrowRight") {
        e.preventDefault();
        scrollToSection(currentSection + 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        scrollToSection(currentSection - 1);
      }
    };

    const container = scrollRef.current;
    container?.addEventListener("wheel", handleWheel, { passive: false });
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      container?.removeEventListener("wheel", handleWheel);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [horizontalEnabled, currentSection, scrollToSection]);

  return (
    <div className="relative min-h-screen overflow-x-hidden bg-black text-white">
      <ShaderBackdrop />
      <GrainOverlay />
      <CustomCursor />

      {/* Top Navigation */}
      <nav className="fixed top-0 right-0 left-0 z-30 flex items-center justify-between border-b border-white/10 bg-black/25 px-6 py-4 backdrop-blur-md md:px-12">
        <button
          type="button"
          onClick={() => scrollToSection(0)}
          className="text-left text-sm font-medium tracking-tight text-white"
        >
          Alumnx AI Labs
        </button>

        <div className="hidden items-center gap-6 md:flex">
          {SECTIONS.map((sec, idx) => (
            <button
              key={sec.id}
              type="button"
              onClick={() => scrollToSection(idx)}
              className={`text-xs transition ${
                currentSection === idx
                  ? "text-white underline underline-offset-8"
                  : "text-white/70 hover:text-white"
              }`}
            >
              {sec.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-2">
          <Link
            href="/login"
            className="rounded-full border border-white/20 bg-white/10 px-4 py-1.5 text-xs font-medium text-white backdrop-blur transition hover:bg-white/20"
          >
            Sign in
          </Link>
          <Link
            href="/register"
            className="rounded-full bg-white px-4 py-1.5 text-xs font-medium text-black transition hover:bg-zinc-200"
          >
            Get started
          </Link>
        </div>
      </nav>

      {/* Sections Container */}
      <div
        ref={scrollRef}
        className={`relative z-10 ${
          horizontalEnabled
            ? "flex h-screen w-screen snap-x snap-mandatory overflow-x-auto overflow-y-hidden"
            : "flex flex-col"
        }`}
        style={{ scrollbarWidth: "none" }}
      >
        {/* 1. Hero */}
        <section
          id="home"
          className={`flex min-h-screen flex-col justify-end px-6 pt-28 pb-16 md:px-12 ${
            horizontalEnabled ? "w-screen shrink-0 snap-start" : ""
          }`}
        >
          <div className="max-w-3xl">
            <div className="mb-4 inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-3.5 py-1 text-xs text-white/90 backdrop-blur">
              <Sparkles className="h-3.5 w-3.5 text-[#F6D776]" />
              <span>Hyderabad · Practitioner-Led AI Programs & Jobs</span>
            </div>
            <h1 className="text-4xl font-light tracking-tight text-white sm:text-6xl lg:text-7xl">
              Learn AI by building it. Get hired for it.
            </h1>
            <p className="mt-5 max-w-xl text-base text-white/85 sm:text-lg">
              Ask our AI assistant about Alumnx AI Labs programs, curriculum, and the FDE Talent
              Hunt, or upload your resume to find matching jobs on the Alumnx portal.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                href="/register"
                className="inline-flex items-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-medium text-black transition hover:bg-zinc-200"
              >
                <span>Launch AI Assistant</span>
                <ArrowRight className="h-4 w-4" />
              </Link>
              <button
                type="button"
                onClick={() => scrollToSection(1)}
                className="rounded-full border border-white/25 bg-white/10 px-6 py-3 text-sm font-medium text-white backdrop-blur transition hover:bg-white/20"
              >
                Explore Programs
              </button>
            </div>
          </div>
        </section>

        {/* 2. Programs */}
        <section
          id="programs"
          className={`flex min-h-screen flex-col justify-center px-6 py-24 md:px-12 ${
            horizontalEnabled ? "w-screen shrink-0 snap-start" : ""
          }`}
        >
          <div className="mx-auto w-full max-w-6xl">
            <p className="text-xs uppercase tracking-widest text-white/70">Programs & Challenge</p>
            <h2 className="mt-2 text-3xl font-light text-white sm:text-5xl">
              Built for builders and leaders
            </h2>
            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {PROGRAMS.map((prog) => (
                <div
                  key={prog.name}
                  className="rounded-2xl border border-white/15 bg-black/40 p-6 backdrop-blur-md"
                >
                  <p className="text-xs text-blue-300">{prog.audience}</p>
                  <h3 className="mt-2 text-lg font-medium text-white">{prog.name}</h3>
                  <p className="mt-2 text-2xl font-light text-white">{prog.fee}</p>
                  <p className="mt-3 text-xs leading-relaxed text-white/75">{prog.detail}</p>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-2xl border border-white/15 bg-black/40 p-5 backdrop-blur-md">
              <p className="text-xs font-medium text-amber-300">
                FDE Talent Hunt (29 Dec 2026 – 3 Jan 2027)
              </p>
              <p className="mt-1 text-xs text-white/80">
                Solo AI agent challenge. Top 2 win a paid 2-month FDE internship at Alumnx AI Labs;
                ranks 3–5 receive a personal referral from Vijender; every participant receives a
                certificate.
              </p>
            </div>
          </div>
        </section>

        {/* 3. Projects */}
        <section
          id="projects"
          className={`flex min-h-screen flex-col justify-center px-6 py-24 md:px-12 ${
            horizontalEnabled ? "w-screen shrink-0 snap-start" : ""
          }`}
        >
          <div className="mx-auto w-full max-w-6xl">
            <p className="text-xs uppercase tracking-widest text-white/70">Applied AI</p>
            <h2 className="mt-2 text-3xl font-light text-white sm:text-5xl">
              Real systems we build and teach
            </h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {PROJECTS.map((proj) => (
                <div
                  key={proj.title}
                  className="rounded-2xl border border-white/15 bg-black/40 p-5 backdrop-blur-md"
                >
                  <p className="text-[11px] text-amber-300">{proj.domain}</p>
                  <h3 className="mt-1.5 text-base font-medium text-white">{proj.title}</h3>
                  <p className="mt-2 text-xs leading-relaxed text-white/75">{proj.summary}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* 4. About */}
        <section
          id="about"
          className={`flex min-h-screen flex-col justify-center px-6 py-24 md:px-12 ${
            horizontalEnabled ? "w-screen shrink-0 snap-start" : ""
          }`}
        >
          <div className="mx-auto w-full max-w-4xl rounded-3xl border border-white/15 bg-black/45 p-8 backdrop-blur-md sm:p-12">
            <p className="text-xs uppercase tracking-widest text-white/70">About Vijender Pochampally</p>
            <h2 className="mt-2 text-3xl font-light text-white sm:text-4xl">
              Taught by someone who ships
            </h2>
            <p className="mt-4 text-sm leading-relaxed text-white/85">
              Founder and CEO of Alumnx AI Labs, Vijender holds a B.Tech from IIT Guwahati and an
              MBA from SIBM Pune. Across a 20+ year career spanning TCS, Infosys, Deloitte,
              BuzzBoard, and HighRadius, he stepped away from a Director-level role in 2024 to
              build a place where engineers and leaders learn AI by shipping real systems.
            </p>
            <p className="mt-4 text-xs text-white/70">
              Note: Alumnx AI Labs does not guarantee job placement. We guarantee hands-on projects
              and structured support for deserving candidates.
            </p>
            <div className="mt-6">
              <a
                href="https://linkedin.com/in/vijenderp"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-4 py-2 text-xs text-white hover:bg-white/20"
              >
                <span>LinkedIn: linkedin.com/in/vijenderp</span>
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </div>
        </section>

        {/* 5. Contact */}
        <section
          id="contact"
          className={`flex min-h-screen flex-col justify-center px-6 py-24 md:px-12 ${
            horizontalEnabled ? "w-screen shrink-0 snap-start" : ""
          }`}
        >
          <div className="mx-auto w-full max-w-4xl">
            <p className="text-xs uppercase tracking-widest text-white/70">Contact</p>
            <h2 className="mt-2 text-3xl font-light text-white sm:text-5xl">
              Connect with Alumnx AI Labs
            </h2>
            <div className="mt-8 grid gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-white/15 bg-black/45 p-5 backdrop-blur-md">
                <Mail className="h-4 w-4 text-blue-300" />
                <p className="mt-3 text-xs text-white/60">Email</p>
                <a href="mailto:support@alumnx.com" className="mt-1 block text-sm text-white hover:underline">
                  support@alumnx.com
                </a>
              </div>
              <div className="rounded-2xl border border-white/15 bg-black/45 p-5 backdrop-blur-md">
                <Phone className="h-4 w-4 text-amber-300" />
                <p className="mt-3 text-xs text-white/60">Phone / WhatsApp</p>
                <p className="mt-1 text-sm text-white">+91 99490 14298</p>
              </div>
              <div className="rounded-2xl border border-white/15 bg-black/45 p-5 backdrop-blur-md">
                <MapPin className="h-4 w-4 text-emerald-300" />
                <p className="mt-3 text-xs text-white/60">Office</p>
                <p className="mt-1 text-xs leading-relaxed text-white/90">
                  5th Floor, CS Coworking Spaces, Whitefields, Kondapur, Hyderabad, Telangana 500084
                </p>
              </div>
            </div>

            <footer className="mt-12 flex flex-wrap items-center justify-between gap-4 border-t border-white/15 pt-6 text-xs text-white/70">
              <span>Alumnx AI Labs · alumnx.com</span>
              <div className="flex gap-5">
                <Link href="/terms" className="hover:text-white">
                  Terms and Conditions
                </Link>
                <Link href="/privacy" className="hover:text-white">
                  Privacy Policy
                </Link>
              </div>
            </footer>
          </div>
        </section>
      </div>
    </div>
  );
}

"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Poppins } from "next/font/google";
import { Search, ShieldAlert } from "lucide-react";
import { apiFetch } from "@/lib/api";

const poppins = Poppins({
  subsets: ["latin"],
  weight: ["300", "400", "500", "600"],
});

const NAV_ITEMS = [
  { href: "/admin", label: "Overview" },
  { href: "/admin/conversations", label: "Conversations" },
  { href: "/admin/costs", label: "Costs" },
  { href: "/admin/knowledge-base", label: "Knowledge Base" },
];

function getInitials(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "AD";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function AdminLayout({ children }) {
  const pathname = usePathname();
  const router = useRouter();
  const [user, setUser] = useState(null);
  const [status, setStatus] = useState("loading");
  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");

  useEffect(() => {
    let active = true;
    async function checkAdmin() {
      try {
        const data = await apiFetch("/api/auth/me");
        if (!active) return;
        if (data.user?.role !== "admin") {
          setStatus("forbidden");
          return;
        }
        setUser(data.user);
        setStatus("ready");
      } catch (err) {
        if (!active) return;
        if (err.status === 401) {
          router.push("/login");
          return;
        }
        setStatus("forbidden");
      }
    }
    checkAdmin();
    return () => {
      active = false;
    };
  }, [router]);

  function handleSearchSubmit(e) {
    e.preventDefault();
    const q = searchQuery.trim();
    router.push(q ? `/admin/conversations?q=${encodeURIComponent(q)}` : "/admin/conversations");
  }

  if (status === "loading") {
    return (
      <div className={`${poppins.className} min-h-screen bg-[#000000] p-6 text-white`}>
        <div className="mx-auto max-w-[1400px] space-y-4">
          <div className="h-14 animate-pulse rounded-full bg-[#161618]" />
          <div className="grid gap-4 lg:grid-cols-12">
            <div className="h-80 animate-pulse rounded-3xl bg-[#161618] lg:col-span-5" />
            <div className="h-80 animate-pulse rounded-3xl bg-[#161618] lg:col-span-3" />
            <div className="h-80 animate-pulse rounded-3xl bg-[#161618] lg:col-span-4" />
          </div>
        </div>
      </div>
    );
  }

  if (status === "forbidden") {
    return (
      <div
        className={`${poppins.className} flex min-h-screen flex-col items-center justify-center bg-[#000000] px-6 text-center text-white`}
      >
        <ShieldAlert className="h-10 w-10 text-[#F6D776]" />
        <h1 className="mt-4 text-2xl font-medium">403 — Admin Access Required</h1>
        <p className="mt-2 max-w-md text-sm text-zinc-400">
          You do not have permission to view the Alumnx AI Labs admin dashboard.
        </p>
        <Link
          href="/chat"
          className="mt-6 rounded-full bg-white px-5 py-2 text-sm font-medium text-black hover:bg-zinc-200"
        >
          Back to Chat
        </Link>
      </div>
    );
  }

  return (
    <div className={`${poppins.className} min-h-screen bg-[#000000] text-white`}>
      <div className="mx-auto max-w-[1400px] px-4 py-5 sm:px-6">
        <header className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <Link href="/admin" className="text-lg font-semibold tracking-tight text-white">
            Alumnx AI Labs
          </Link>

          <nav className="flex flex-wrap items-center gap-1 rounded-full border border-[#2E2E33] bg-[#161618] p-1">
            {NAV_ITEMS.map((item) => {
              const active =
                item.href === "/admin"
                  ? pathname === "/admin"
                  : pathname.startsWith(item.href);
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`rounded-full px-4 py-1.5 text-xs font-medium transition sm:text-sm ${
                    active ? "bg-white text-black" : "text-zinc-400 hover:text-white"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <div className="flex items-center gap-2.5">
            {searchOpen ? (
              <form onSubmit={handleSearchSubmit} className="flex items-center">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search conversations..."
                  autoFocus
                  className="w-44 rounded-full border border-[#2E2E33] bg-[#161618] px-3.5 py-2 text-xs text-white outline-none focus:border-[#C9ADF0]"
                />
              </form>
            ) : (
              <button
                type="button"
                onClick={() => setSearchOpen(true)}
                aria-label="Search conversations"
                className="flex h-10 w-10 items-center justify-center rounded-full border border-[#2E2E33] bg-[#161618] text-zinc-300 transition hover:border-zinc-500 hover:text-white"
              >
                <Search className="h-4 w-4" />
              </button>
            )}

            <div className="flex items-center gap-2.5 rounded-full border border-[#2E2E33] bg-[#161618] py-1 pr-3.5 pl-1.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#222226] text-xs font-semibold text-[#C9ADF0]">
                {getInitials(user?.name)}
              </div>
              <div className="hidden text-left sm:block">
                <p className="text-xs font-medium leading-tight text-white">{user?.name}</p>
                <p className="text-[10px] leading-tight text-zinc-400">{user?.email}</p>
              </div>
            </div>
          </div>
        </header>

        {children}
      </div>
    </div>
  );
}

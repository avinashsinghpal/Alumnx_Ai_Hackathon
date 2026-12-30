"use client";

export default function GlobalError({ reset }) {
  return (
    <html lang="en" className="dark">
      <body className="flex min-h-screen flex-col items-center justify-center bg-black px-6 text-center text-white">
        <h1 className="text-2xl font-light">Service temporarily unavailable</h1>
        <p className="mt-2 max-w-md text-sm text-zinc-400">
          Please refresh the page or try again shortly.
        </p>
        <button
          type="button"
          onClick={() => reset?.()}
          className="mt-6 rounded-full bg-white px-5 py-2 text-xs font-medium text-black"
        >
          Reload
        </button>
      </body>
    </html>
  );
}

"use client";

import { useEffect } from "react";
import { BrokenMachineIcon } from "@/components/pwa/BrokenMachineIcon";
import { PwaErrorMask } from "@/components/pwa/PwaErrorMask";
import { useIsStandalonePwa } from "@/lib/pwa/useIsStandalonePwa";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  const isStandalone = useIsStandalonePwa();

  useEffect(() => {
    // Keep a breadcrumb for debugging while still showing a friendly mask.
    // eslint-disable-next-line no-console
    console.error("Global error:", error);
  }, [error]);

  if (isStandalone === true) {
    return <PwaErrorMask />;
  }

  return (
    <html lang="en">
      <body className="min-h-svh bg-app text-white flex items-center justify-center px-6 text-center">
        <div className="max-w-md flex flex-col items-center gap-4">
          <BrokenMachineIcon />
          <div>
            <div className="text-2xl font-bold">Something went wrong</div>
            <div className="text-zinc-400 text-sm mt-2">Please try again.</div>
          </div>
          <button
            type="button"
            onClick={() => reset()}
            className="mt-2 rounded-full bg-gradient-to-r from-blue-700 to-blue-900 px-6 py-3 font-bold text-white hover:from-blue-600 hover:to-blue-800 transition-colors"
          >
            Retry
          </button>
        </div>
      </body>
    </html>
  );
}


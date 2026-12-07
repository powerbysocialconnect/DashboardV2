"use client";

import { useEffect } from "react";

export default function Error({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <main className="min-h-screen flex items-center justify-center p-6 bg-white">
      <div className="text-center space-y-6 max-w-md">
        <h1 className="text-2xl font-bold tracking-tight text-gray-900">
          Something went wrong
        </h1>
        <p className="text-gray-500">
          The page could not load. Try again, or go back and retry the step.
        </p>
        <div className="flex items-center justify-center gap-4">
          <button
            type="button"
            onClick={() => retry()}
            className="border-b-2 border-black pb-1 font-bold text-sm tracking-widest uppercase text-black"
          >
            Try again
          </button>
          <button
            type="button"
            onClick={() => window.history.back()}
            className="text-sm text-gray-500 hover:text-black"
          >
            Go back
          </button>
        </div>
      </div>
    </main>
  );
}

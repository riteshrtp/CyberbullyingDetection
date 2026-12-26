"use client";

import { useEffect, useState } from "react";
import type { Analysis } from "@/moderation/types";

/** Asks the server how a draft reads, shortly after the person stops typing. */
export function useCheck(text: string): { analysis: Analysis; text: string } | null {
  const [result, setResult] = useState<{ analysis: Analysis; text: string } | null>(null);
  useEffect(() => {
    if (!text.trim()) return setResult(null);
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/check", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ text }),
          signal: controller.signal,
        });
        if (response.ok) setResult({ analysis: await response.json(), text });
      } catch {
        // A missed hint is harmless: the server checks again when the post is sent.
      }
    }, 350);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [text]);
  return result;
}

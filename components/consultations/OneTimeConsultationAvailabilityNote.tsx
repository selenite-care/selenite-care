"use client";

import { useEffect, useState } from "react";

export default function OneTimeConsultationAvailabilityNote() {
  const [isUnavailable, setIsUnavailable] = useState(false);

  useEffect(() => {
    const controller = new AbortController();

    async function loadAvailability() {
      try {
        const response = await fetch("/api/settings/public", {
          cache: "no-store",
          signal: controller.signal,
        });
        if (!response.ok) return;

        const settings = (await response.json()) as {
          oneTimeConsultation?: { enabled?: boolean };
        } | null;
        if (!controller.signal.aborted) {
          setIsUnavailable(settings?.oneTimeConsultation?.enabled === false);
        }
      } catch {
        // The availability note is optional; staff can still manage bookings.
      }
    }

    void loadAvailability();
    return () => controller.abort();
  }, []);

  return isUnavailable ? (
    <p className="mt-2 text-sm font-medium text-amber-800 dark:text-amber-300">
      Not currently offered to new clients
    </p>
  ) : null;
}

"use client";

import { useEffect, useState } from "react";

const day = (date: Date, timeZone?: string) =>
  new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", timeZone }).format(date);

/** 10:24, Yesterday or 16 Dec, in the reader's own time zone. */
export function ShortTime({ iso }: { iso: string }) {
  const date = new Date(iso);
  const [label, setLabel] = useState(() => day(date, "UTC"));
  useEffect(() => {
    const when = new Date(iso);
    const now = new Date();
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 1);
    const time = new Intl.DateTimeFormat("en-GB", { hour: "2-digit", minute: "2-digit" }).format(when);
    const same = (other: Date) => when.toDateString() === other.toDateString();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setLabel(same(now) ? time : same(yesterday) ? "Yesterday" : day(when));
  }, [iso]);
  return <time dateTime={iso}>{label}</time>;
}

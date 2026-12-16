"use client";

import React from "react";
import { usePlumber } from "./usePlumber";

export default function PlumberFooter() {
  const { content } = usePlumber();
  const s = content.footer ?? {};
  return (
    <footer className="bp-footer">
      <div className="bp-wrap bp-footer-bottom">
        <span>{String(s.copyright || "© 2026 Bracken Pipe & Heat")}</span>
      </div>
    </footer>
  );
}

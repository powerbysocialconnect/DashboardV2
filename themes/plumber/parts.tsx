"use client";

import React from "react";
import { EditorSectionMarker } from "@/components/themes/shared/EditorSectionMarker";
import theme from "./definition";
import { usePlumber } from "./usePlumber";

const LABELS: Record<string, string> = Object.fromEntries(theme.editableSections.map((s) => [s.id, s.label]));

export function Mark({ id, children }: { id: string; children: React.ReactNode }) {
  const { content, isPreview } = usePlumber();
  return (
    <EditorSectionMarker
      sectionId={id}
      label={LABELS[id] ?? id}
      isPreview={isPreview}
      section={(content as Record<string, any>)[id]}
    >
      {children}
    </EditorSectionMarker>
  );
}

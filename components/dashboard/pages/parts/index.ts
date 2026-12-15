import type { ComponentType } from "react";
import type { PartKind } from "@/lib/pages/parts";
import type { PartEditorProps } from "./shared";
import { TitleEditor } from "./TitleEditor";
import { TextEditor } from "./TextEditor";
import { ImageEditor } from "./ImageEditor";
import { ButtonEditor } from "./ButtonEditor";
import { FaqEditor } from "./FaqEditor";
import { GalleryEditor } from "./GalleryEditor";
import { SpaceEditor } from "./SpaceEditor";
import { ReviewsEditor } from "./ReviewsEditor";

/** The editor form for each part kind. Add one line here when you add a part. */
export const PART_EDITORS: Record<PartKind, ComponentType<PartEditorProps>> = {
  title: TitleEditor,
  text: TextEditor,
  image: ImageEditor,
  button: ButtonEditor,
  faq: FaqEditor,
  gallery: GalleryEditor,
  space: SpaceEditor,
  reviews: ReviewsEditor,
};

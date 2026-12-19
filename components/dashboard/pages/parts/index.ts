import type { ComponentType } from "react";
import type { PartKind } from "@/lib/pages/parts";
import type { PartEditorProps } from "./shared";
import { TitleEditor } from "./TitleEditor";
import { TextEditor } from "./TextEditor";
import { ImageEditor } from "./ImageEditor";
import { IconRowEditor } from "./IconRowEditor";
import { ButtonEditor } from "./ButtonEditor";
import { FaqEditor } from "./FaqEditor";
import { GalleryEditor } from "./GalleryEditor";
import { SpaceEditor } from "./SpaceEditor";
import { ReviewsEditor } from "./ReviewsEditor";
import { LogoStripEditor } from "./LogoStripEditor";
import { NumbersBarEditor } from "./NumbersBarEditor";

/** The editor form for each part kind. Add one line here when you add a part. */
export const PART_EDITORS: Record<PartKind, ComponentType<PartEditorProps>> = {
  title: TitleEditor,
  text: TextEditor,
  image: ImageEditor,
  icon_row: IconRowEditor,
  button: ButtonEditor,
  faq: FaqEditor,
  gallery: GalleryEditor,
  logo_strip: LogoStripEditor,
  numbers_bar: NumbersBarEditor,
  space: SpaceEditor,
  reviews: ReviewsEditor,
};

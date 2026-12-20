/** Inputs that decide whether a stall shows example content. */
export interface ExampleModeInput {
  stall: unknown;
  isPreview: boolean;
  itemCount: number;
}

/** A live stall (not a theme demo or preview) with no items yet. */
export function isLiveEmptyStall({ stall, isPreview, itemCount }: ExampleModeInput): boolean {
  return Boolean(stall) && !isPreview && itemCount === 0;
}

/** Example names, prices, and links may show only in a theme demo or a preview with no items. */
export function showsExampleContent(input: ExampleModeInput): boolean {
  return input.itemCount === 0 && !isLiveEmptyStall(input);
}

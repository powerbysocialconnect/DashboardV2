// Long store names are scaled down in the header so they wrap to two lines at 390px.
// Names of 18 characters or fewer keep the theme's normal size.
export const HEADER_NAME_LONG_LENGTH = 18;
export const HEADER_NAME_LONG_ZOOM = 0.7;

export function headerNameZoom(name: string): number | undefined {
  return name.trim().length > HEADER_NAME_LONG_LENGTH ? HEADER_NAME_LONG_ZOOM : undefined;
}

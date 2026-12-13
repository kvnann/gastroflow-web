/** Id of the element holding the page content; the skip link and route changes target it. */
export const CONTENT_ID = 'content';

/**
 * Moves focus to the page heading, or to the content area when the page has no focusable
 * heading, so screen readers announce the page that replaced the previous one.
 */
export function focusPageHeading(): void {
  const content = document.getElementById(CONTENT_ID);
  const heading = content?.querySelector<HTMLElement>('h1[tabindex="-1"]');
  (heading ?? content)?.focus();
}

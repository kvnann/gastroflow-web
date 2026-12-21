/**
 * Starts a browser download of a presigned URL through a transient anchor. The URL is valid for
 * 60 seconds and never stored anywhere.
 */
export function downloadUrl(url: string, fileName: string): void {
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = fileName;
  anchor.rel = 'noopener';
  document.body.append(anchor);
  anchor.click();
  anchor.remove();
}

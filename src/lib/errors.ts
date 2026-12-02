/** An error whose message is safe and useful to show directly to the user. */
export class FriendlyError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'FriendlyError';
  }
}

export function errorMessage(e: unknown): string {
  if (e instanceof FriendlyError) return e.message;
  if (e instanceof DOMException && e.name === 'AbortError') return 'Cancelled.';
  return 'Something went wrong while processing the file on your device. Try a smaller image or a different browser.';
}

/** Let the browser paint between heavy steps so the UI stays responsive. */
export const tick = () => new Promise<void>((r) => setTimeout(r, 0));

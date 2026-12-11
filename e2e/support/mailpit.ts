import { MAILPIT_URL, WEB_URL } from './urls';

const POLL_TIMEOUT_MS = 15_000;
const POLL_INTERVAL_MS = 500;

interface MessageSummary {
  ID: string;
}

interface SearchResponse {
  messages: MessageSummary[];
}

interface Message {
  Text: string;
  HTML: string;
}

async function getJson<T>(path: string): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${MAILPIT_URL}${path}`);
  } catch (cause) {
    throw new Error(
      `Mailpit is not reachable at ${MAILPIT_URL}; start the local stack with ./scripts/smoke.sh --app`,
      { cause },
    );
  }
  if (!response.ok) throw new Error(`Mailpit ${path} responded ${String(response.status)}`);
  return (await response.json()) as T;
}

function extractLink(message: Message, pathname: string | undefined): string | undefined {
  const pattern = new RegExp(`${WEB_URL.replaceAll('.', '\\.')}/[^\\s"'<>]+`, 'g');
  for (const source of [message.Text, message.HTML]) {
    for (const match of source.matchAll(pattern)) {
      const link = match[0].replaceAll('&amp;', '&');
      if (!pathname || new URL(link).pathname === pathname) return link;
    }
  }
  return undefined;
}

/**
 * Waits for a mail to `to` and returns the first web app link in the newest matching message.
 *
 * @param to Recipient address.
 * @param pathname Only accept a link with this path (for example `/reset-password`), so mails
 *   of other kinds sent to the same address are skipped.
 */
export async function latestMailLink(to: string, pathname?: string): Promise<string> {
  const deadline = Date.now() + POLL_TIMEOUT_MS;
  while (Date.now() < deadline) {
    // Mailpit lists newest first.
    const { messages } = await getJson<SearchResponse>(
      `/api/v1/search?query=${encodeURIComponent(`to:${to}`)}`,
    );
    for (const { ID } of messages) {
      const message = await getJson<Message>(`/api/v1/message/${encodeURIComponent(ID)}`);
      const link = extractLink(message, pathname);
      if (link) return link;
    }
    await new Promise((resolve) => setTimeout(resolve, POLL_INTERVAL_MS));
  }
  throw new Error(`No mail with a web app link for ${to} within ${String(POLL_TIMEOUT_MS)} ms`);
}

import { type EventType, listEventTypes } from "./api/index.ts";

/** What an SDK call resolves to with the default `responseStyle: "fields"`. */
type SdkResult<T> = { data?: T; error?: unknown; response?: Response };

/**
 * The data of a successful SDK answer. Anything else rejects: an error body, a non-2xx status,
 * a network failure, or data that fails `isExpected` (an answer that is not the contract's).
 */
export async function unwrap<T>(
  result: SdkResult<T> | Promise<SdkResult<T>>,
  isExpected: (data: T) => boolean = () => true,
): Promise<T> {
  const { data, error, response } = await result;
  if (error !== undefined || !response?.ok || data === undefined || !isExpected(data)) {
    throw new Error(`Unexpected API answer: ${response?.status ?? "no response"}`);
  }
  return data;
}

/** The event types, as the catalog and the admin page list them. */
export function loadEventTypes(): Promise<EventType[]> {
  return unwrap(listEventTypes(), Array.isArray);
}

/** The admin's list: archived event types too. */
export function loadAllEventTypes(): Promise<EventType[]> {
  return unwrap(listEventTypes({ query: { includeArchived: true } }), Array.isArray);
}

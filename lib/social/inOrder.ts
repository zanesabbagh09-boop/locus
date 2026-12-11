// Clicks on the same thing (a post's vote, its bookmark, a follow) go to the database one at a time, in the order
// they were made. Without this, two quick clicks ("upvote", then "take it back") race, and whichever lands last
// wins, so the server can end up disagreeing with the screen. Different things still go in parallel.
const queues = new Map<string, Promise<unknown>>();

export function inOrder<T>(key: string, run: () => Promise<T>): Promise<T> {
  const before = queues.get(key) ?? Promise.resolve();
  const next = before.catch(() => {}).then(run);
  queues.set(key, next);
  next.finally(() => {
    if (queues.get(key) === next) queues.delete(key);
  }).catch(() => {});
  return next;
}

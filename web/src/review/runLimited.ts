// Runs task on each item, at most `limit` at a time. The first failure starts
// no more tasks, and is thrown once the ones in flight settle.
export async function runLimited<T>(items: ReadonlyArray<T>, limit: number, task: (item: T) => Promise<unknown>): Promise<void> {
  let next = 0
  let failure: { error: unknown } | null = null
  const worker = async () => {
    while (failure === null && next < items.length) {
      const item = items[next++]
      try {
        await task(item)
      } catch (error) {
        failure ??= { error }
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker))
  if (failure !== null) throw (failure as { error: unknown }).error
}

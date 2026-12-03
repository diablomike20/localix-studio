/**
 * The core's `write` effect: a file's whole text replaced only while it still reads what the core
 * expects (the agent may have changed it again since), written to a temporary file and renamed so
 * a reader never sees half of it. Studio's editor sees the change through its file watcher.
 */
import { readFile, rename, writeFile } from 'node:fs/promises'

/** Whether the file was replaced. */
export async function writeIfUnchanged(
  path: string,
  expected: string,
  text: string,
): Promise<boolean> {
  const current = await readFile(path, 'utf8').catch(() => null)
  if (current !== expected) return false
  const temporary = `${path}.localix-${process.pid}.tmp`
  await writeFile(temporary, text)
  await rename(temporary, path)
  return true
}

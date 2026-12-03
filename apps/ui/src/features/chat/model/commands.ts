/**
 * What the chat asks Studio to do, carried out in the workbench: open a file or a diff in the
 * project that holds it, put text on the clipboard, run a command in a terminal, show a notice. A path outside every project
 * opens nothing and says so; the chat names files by absolute path.
 */
import type { StudioCommand } from '@localixai/api/localixd-bridge'
import { createTwoFilesPatch } from 'diff'

import { projectOfPath, useProjectStore } from '@/entities/project'
import { inspector } from '@/shared/lib/inspectorBus'
import { toast } from '@/shared/lib/notify'
import { platformCapabilities } from '@/shared/lib/platformCapabilities'

function projectFor(path: string): string | null {
  const project = projectOfPath(useProjectStore.getState().projects, path)
  if (!project) {
    toast.info(`${path} is outside every project in Studio`)
    return null
  }
  return project.id
}

export function runChatCommand(command: StudioCommand): void {
  switch (command.kind) {
    case 'file.open':
    case 'file.reveal': {
      const projectId = projectFor(command.path)
      if (!projectId) return
      const lines = command.kind === 'file.open' ? command.lines : null
      inspector.openFile({
        projectId,
        path: command.path,
        ...(lines ? { line: lines.start, endLine: lines.end } : {}),
      })
      return
    }
    case 'diff': {
      const projectId = projectFor(command.path)
      if (!projectId) return
      inspector.openDiff({
        projectId,
        path: command.path,
        title: command.title,
        diff: createTwoFilesPatch(command.path, command.path, command.before, command.after),
      })
      return
    }
    case 'copy':
    case 'code.insert':
      void platformCapabilities().clipboard.writeText(command.text)
      return
    case 'code.terminal': {
      // Run where the person is working; with no project open there is no folder to run it in.
      const projectId = useProjectStore.getState().activeProjectId
      if (projectId) inspector.openTerminal(projectId, { mode: 'new', command: command.text })
      return
    }
    case 'notify':
      if (command.level === 'error') toast.error(command.text)
      else toast.info(command.text)
      break
    // The rest (a whole change set, an image, an attachment picker, the status line) have no
    // Studio surface yet; the chat itself shows what they carry.
    case 'attach':
    case 'changes':
    case 'code.file':
    case 'image.open':
    case 'open-chat':
    case 'ref.show':
    case 'status':
    case 'text.show':
  }
}

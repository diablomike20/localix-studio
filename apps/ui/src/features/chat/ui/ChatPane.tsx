/**
 * The shared Localix Code chat, drawn in a Studio pane: its home (the chats localixd indexes and a
 * new chat) and each chat, the same ui the VS Code extension and the macOS app draw. One pane is
 * one view of the core in the API; Studio carries out what the chat asks of it (`onCommand`).
 */
import { App, type Saved } from '@localix-ai/code-ui'
import type { StudioCommand } from '@localixai/api/localixd-bridge'
import { loadJSON, saveJSON } from '@localixai/mini-app-sdk/ui/storage'
import { useEffect, useLayoutEffect, useState, useSyncExternalStore } from 'react'

import { activeEditor, subscribeActiveEditor } from '@/shared/lib/chatEditorContext'
import { composerBus, type ComposerTarget } from '@/shared/lib/composerBus'
import { openChatView, type ChatView } from '../model/chatView'
import './chat.css'

export interface ChatPaneProps {
  /** The view's id: stable for the pane, so a reload reopens the same chat. */
  readonly view: string
  /** The project whose window draws the chat: a new chat starts in its folder. */
  readonly project: string | null
  readonly onCommand: (command: StudioCommand) => void
}

const savedKey = (view: string) => `localix.chat.${view}`

export function ChatPane({ view, project, onCommand }: ChatPaneProps) {
  const onCommandRef = useLatest(onCommand)
  const [chat, setChat] = useState<ChatView | null>(null)
  useEffect(() => {
    const opened = openChatView(view, {
      project,
      saved: loadJSON<Saved>(savedKey(view)),
      save: (saved) => saveJSON(savedKey(view), saved),
      onCommand: (command) => onCommandRef.current(command),
      onError: (error) => console.warn('[chat] request failed', error),
    })
    setChat(opened)
    return () => opened.dispose(false)
  }, [view, project, onCommandRef])
  return chat ? <ChatSurface chat={chat} /> : null
}

function ChatSurface({ chat }: { readonly chat: ChatView }) {
  const snap = useSyncExternalStore(chat.store.subscribe, chat.store.snapshot)
  // This pane takes what the workbench hands the chat (`composerBus`): on mount, and again
  // whenever the person uses it, so the chat they used last is the one that receives.
  const [target] = useState(() => {
    const take: ComposerTarget = (insert) => {
      chat.store.receive({ type: 'insert', parts: insert.parts })
      chat.store.receive({ type: 'focus' })
      return true
    }
    return take
  })
  useEffect(() => composerBus.attach(target), [target])
  // The focused file editor is the composer's implicit context, as the editor's is in VS Code.
  useEffect(() => {
    chat.store.receive({ type: 'editor', editor: activeEditor() })
    return subscribeActiveEditor((editor) => chat.store.receive({ type: 'editor', editor }))
  }, [chat])
  return (
    <div
      className="lx-studio-chat"
      data-place="editor"
      onPointerDownCapture={() => composerBus.attach(target)}
    >
      <App state={snap.view} route={snap.route} host={chat.store.host} place="editor" slots={{}} />
    </div>
  )
}

function useLatest<T>(value: T): { readonly current: T } {
  const [ref] = useState(() => ({ current: value }))
  useLayoutEffect(() => {
    ref.current = value
  })
  return ref
}

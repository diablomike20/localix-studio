import type { z } from 'zod'

import type { AgentWait } from '../agent-wait'
import { askAgentForTurn, type TableRef, type Wake } from './agent-turn'
import { openJsonStore } from './json-store'

/** What every turn game keeps beside its rules: the wait the board shows for the agent's turn. */
export interface TurnGameState {
  waiting?: AgentWait | null
}

/** The hosts a game's backend load hands its table; only the backend load carries `wake`. */
export interface TurnTableHosts {
  /** The project's folder for this mini app; rejects for a project the user does not own. */
  resolveDir?: (userId: string, projectId: string) => Promise<string>
  /** `ctx.host.wake` — present on the backend load, where the routes live. */
  wake?: Wake
}

export interface TurnTableOptions<G extends TurnGameState> extends TurnTableHosts {
  /** What the game is called when there is nowhere to keep it: "board", "table". */
  noun: string
  now: () => string
  schema: z.ZodType<G>
  /** A fresh game, for a project that has none yet. */
  initial: () => G
  /** Whether the agent owes a turn now. */
  owes: (game: G) => boolean
  /** The position's identity: one wake per key, and an answer only for the key it was asked. */
  key: (game: G) => string
  /** Whether a game is still the one that owes the turn asked for (playing, or the round open). */
  live: (game: G) => boolean
  /**
   * What the woken chat reads for the agent's turn, and the tools that answer it. The wake is
   * delivered once per position: its key is {@link key}, so a double click, a retried request and
   * a reminder for the same position are the same wake.
   */
  agentTurn: (game: G) => { message: string; tools: string[] }
}

/**
 * THE GAME AT EACH CHAT'S TABLE, and the turn-taking every game against the chat agent shares.
 *
 * One game per project, kept in that project's own folder (`resolveDir`, the host's project
 * storage). Every operation names its project and resolves the folder AGAIN, through the host's
 * ownership check: a project that was deleted rejects before anything is read or written.
 *
 * The other side of every table is the project's chat agent. A PERSON acts in the view
 * (`personTurn`), and after that the agent may owe a turn, so its chat is woken — once per position
 * (`key`), unless `remind` asks again — and it answers with the game's tool later. The AGENT acting
 * through its tools is never asked for anything: a tool that woke the agent would wake it again on
 * every move.
 */
export function createTurnTable<G extends TurnGameState>(options: TurnTableOptions<G>) {
  const { now, key, live, owes } = options

  const storeFor = async (table: TableRef) => {
    if (!options.resolveDir)
      throw new Error(`This app keeps no per-project data, so it cannot hold a ${options.noun}.`)
    return openJsonStore({
      dir: await options.resolveDir(table.userId, table.projectId),
      file: 'game.json',
      schema: options.schema,
      initial: options.initial(),
    })
  }

  const read = async (table: TableRef) => (await storeFor(table)).read()

  const update = async (table: TableRef, change: (game: G, at: string) => G) =>
    (await storeFor(table)).update((current) => change(current, now()))

  /**
   * After a person's action: wake the agent for the turn now owed, unless it has been asked for
   * this position already (`again` is the reminder that asks anyway). The answer is recorded only
   * while the table still shows that position — the agent may have moved before it arrived.
   */
  const summon = async (table: TableRef, game: G, again = false): Promise<G> => {
    if (!owes(game) || (game.waiting?.status === 'thinking' && !again)) return game
    const asked = key(game)
    const turn = { ...options.agentTurn(game), key: asked }
    const waiting = await askAgentForTurn(options.wake, table, turn, now())
    return update(table, (latest) =>
      key(latest) === asked && live(latest) ? { ...latest, waiting } : latest,
    )
  }

  return {
    read,
    /** A change nobody is asked about: a tool's new game, a fleet placed anew. */
    update,
    /** What a person does in the view; then the agent is woken for the turn it owes. */
    personTurn: async (table: TableRef, change: (game: G, at: string) => G) =>
      summon(table, await update(table, change)),
    /** Ask again for the turn owed. */
    remind: async (table: TableRef) => summon(table, await read(table), true),
    /**
     * The agent's turn. `answered` says whether it answered the table's own question — a wake was
     * waiting on it — rather than a request typed in the chat.
     */
    agentTurn: async (
      table: TableRef,
      play: (game: G, at: string) => G,
    ): Promise<{ game: G; answered: boolean }> => {
      let answered = false
      const game = await update(table, (current, at) => {
        answered = current.waiting?.status === 'thinking'
        return play(current, at)
      })
      return { game, answered }
    },
  }
}

export type TurnTable<G extends TurnGameState> = ReturnType<typeof createTurnTable<G>>

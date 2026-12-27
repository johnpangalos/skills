export type BfwTaskView = { id: string; state: string; backend: string; rounds: number; cost_usd: number; title: string; reason?: string };
export type BfwBoardView = { run: string; cost_usd: number; budget_usd?: number; paused: boolean; tasks: BfwTaskView[] };

declare module 'claude-code' {
  interface PluginState {
    'brute-force-wall': { board: Shaped<BfwBoardView | null> };
  }
}

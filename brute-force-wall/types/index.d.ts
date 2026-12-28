export type BfwTaskView = { id: string; state: string; backend: string; rounds: number; cost_usd: number; title: string; reason?: string; quiet?: string };
// A cloud runner: what it has been given, since when, and whether that is long enough to look at it.
export type BfwRunnerView = { name: string; url?: string; doing: string; look: boolean };
export type BfwBoardView = { run: string; cost_usd: number; budget_usd?: number; paused: boolean; tasks: BfwTaskView[]; runners?: BfwRunnerView[] };

declare module 'claude-code' {
  interface PluginState {
    'brute-force-wall': { board: Shaped<BfwBoardView | null> };
  }
}

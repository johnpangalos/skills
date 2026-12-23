// Hidden tests: transitions enabled together never leave a parallel state half active
import { createActor, createMachine } from '../src/index.ts';

type Config = Record<string, any>;

const problems = (nodes: any[]): string[] => {
  const active = new Set(nodes);
  const out: string[] = active.size === nodes.length ? [] : ['a state is listed twice'];
  for (const node of nodes) {
    if (node.parent && !active.has(node.parent)) {
      out.push(`${node.id} is active without its parent`);
    }
    const children = Object.values<any>(node.states).filter((c) => c.type !== 'history');
    const count = children.filter((c) => active.has(c)).length;
    if (node.type === 'compound' && count !== 1) {
      out.push(`${node.id} has ${count} active children`);
    }
    if (node.type === 'parallel' && count !== children.length) {
      out.push(`${node.id} has ${count} of ${children.length} regions active`);
    }
  }
  return out;
};

/** Adds entry and exit logging to every state of `states`, by id. */
const logged = (id: string, config: Config, log: string[]): Config => ({
  ...config,
  id,
  entry: (_: any, enq: any) => {
    enq(() => log.push(`enter ${id}`));
  },
  exit: (_: any, enq: any) => {
    enq(() => log.push(`exit ${id}`));
  },
  ...(config.states && {
    states: Object.fromEntries(
      Object.entries<any>(config.states).map(([key, child]) => [
        key,
        child.type === 'history' ? child : logged(`${id}.${key}`, child, log)
      ])
    )
  })
});

const go = (log: string[], name: string, target?: string | string[], reenter = false) => (_: any, enq: any) => {
  enq(() => log.push(`do ${name}`));
  return target ? { target, reenter } : {};
};

const send = (config: Config, log: string[], events = ['E']) => {
  const actor = createActor(createMachine(logged('m', config, log) as any) as any).start();
  log.length = 0;
  for (const type of events) {
    actor.send({ type } as any);
  }
  const snapshot = actor.getSnapshot() as any;
  expect(problems(snapshot.nodes)).toEqual([]);
  return { value: snapshot.value, ids: snapshot.nodes.map((n: any) => n.id).sort() as string[] };
};

const dos = (log: string[]) => log.filter((l) => l.startsWith('do '));

describe('a parallel state targets its own region while a region leaves it', () => {
  const leaving = ['exit m.P.B', 'exit m.P.A.a1', 'exit m.P.A', 'exit m.P', 'do a1', 'enter m.X'];

  it('takes only the transition that leaves (plain objects, as reported)', () => {
    const actor = createActor(
      createMachine({
        id: 'm',
        initial: 'P',
        states: {
          P: {
            type: 'parallel',
            on: { E: { target: '#m.P.B' } },
            states: {
              A: { initial: 'a1', states: { a1: { on: { E: { target: '#m.X' } } } } },
              B: {}
            }
          },
          X: {}
        }
      })
    ).start();
    actor.send({ type: 'E' });
    expect(actor.getSnapshot().value).toBe('X');
    expect(actor.getSnapshot().nodes.map((n) => n.id)).toEqual(['m', 'm.X']);
  });

  it('does not run the actions of the transition that is dropped', () => {
    const log: string[] = [];
    const A = { initial: 'a1', states: { a1: { on: { E: go(log, 'a1', '#m.X') } } } };
    const { value } = send(
      {
        initial: 'P',
        states: { P: { type: 'parallel', on: { E: go(log, 'P', '#m.P.B') }, states: { A, B: {} } }, X: {} }
      },
      log
    );
    expect(value).toBe('X');
    expect(log).toEqual(leaving);
  });

  it('with the regions the other way round', () => {
    const log: string[] = [];
    const A = { initial: 'a1', states: { a1: { on: { E: go(log, 'a1', '#m.X') } } } };
    const { value } = send(
      {
        initial: 'P',
        states: { P: { type: 'parallel', on: { E: go(log, 'P', '#m.P.B') }, states: { B: {}, A } }, X: {} }
      },
      log
    );
    expect(value).toBe('X');
    expect(dos(log)).toEqual(['do a1']);
    expect(log.filter((l) => l.startsWith('enter'))).toEqual(['enter m.X']);
  });

  it('with the target deeper in nested parallel states', () => {
    const log: string[] = [];
    const { value } = send(
      {
        initial: 'P',
        states: {
          P: {
            type: 'parallel',
            on: { E: go(log, 'P', '#m.P.Q.B') },
            states: {
              A: { initial: 'a1', states: { a1: { on: { E: go(log, 'a1', '#m.X') } } } },
              Q: { type: 'parallel', states: { B: {}, C: {} } }
            }
          },
          X: {}
        }
      },
      log
    );
    expect(value).toBe('X');
    expect(dos(log)).toEqual(['do a1']);
  });

  it('with a history state as the target', () => {
    const log: string[] = [];
    const { value } = send(
      {
        initial: 'P',
        states: {
          P: {
            type: 'parallel',
            on: { E: go(log, 'P', '#m.P.Q.last') },
            states: {
              A: { on: { E: go(log, 'A', '#m.X') } },
              Q: { type: 'parallel', states: { B: {}, C: {}, last: { type: 'history', target: 'B' } } }
            }
          },
          X: {}
        }
      },
      log
    );
    expect(value).toBe('X');
    expect(dos(log)).toEqual(['do A']);
  });

  it('for always transitions', () => {
    const log: string[] = [];
    let on = false;
    const when = (fn: any) => (args: any, enq: any) => (on ? fn(args, enq) : undefined);
    const { value } = send(
      {
        initial: 'P',
        states: {
          P: {
            type: 'parallel',
            always: when(go(log, 'P', '#m.P.B')),
            on: {
              E: (_: any, enq: any) => {
                enq(() => {});
                on = true;
                return {};
              }
            },
            states: {
              A: { initial: 'a1', states: { a1: { always: when(go(log, 'a1', '#m.X')) } } },
              B: {}
            }
          },
          X: {}
        }
      },
      log
    );
    expect(value).toBe('X');
    expect(dos(log)).toEqual(['do a1']);
  });
});

it('every region is active after the parallel state is left and entered again', () => {
  const log: string[] = [];
  const { ids } = send(
    {
      initial: 'P',
      states: {
        P: {
          type: 'parallel',
          states: {
            A: { type: 'parallel', on: { E: go(log, 'A', '#m.P.A.a') }, states: { a: {}, b: {} } },
            C: { on: { E: go(log, 'C', '#m.P') } }
          }
        }
      }
    },
    log
  );
  expect(ids).toEqual(['m', 'm.P', 'm.P.A', 'm.P.A.a', 'm.P.A.b', 'm.P.C']);
  // C's transition enters A.a again, so it may also run next to A's
  expect([['do A'], ['do A', 'do C']]).toContainEqual(dos(log));
});

describe('transitions that can be taken together still are', () => {
  it('another region moves between its own states', () => {
    const log: string[] = [];
    const { value } = send(
      {
        initial: 'P',
        states: {
          P: {
            type: 'parallel',
            on: { E: go(log, 'P', '#m.P.B') },
            states: {
              A: { initial: 'a1', states: { a1: { on: { E: go(log, 'a1', '#m.P.A.a2') } }, a2: {} } },
              B: {}
            }
          }
        }
      },
      log
    );
    expect(value).toEqual({ P: { A: 'a2', B: {} } });
    expect(log).toEqual(['exit m.P.A.a1', 'do a1', 'do P', 'enter m.P.A.a2']);
  });

  it('a transition without a target', () => {
    const log: string[] = [];
    const { value } = send(
      {
        initial: 'P',
        states: {
          P: {
            type: 'parallel',
            on: { E: go(log, 'P') },
            states: { A: { on: { E: go(log, 'A', '#m.X') } }, B: {} }
          },
          X: {}
        }
      },
      log
    );
    expect(value).toBe('X');
    expect(dos(log)).toEqual(['do A', 'do P']);
  });

  for (const order of ['AB', 'BA']) {
    it(`a state that targets itself, regions ${order}`, () => {
      const log: string[] = [];
      const regions: Config = {
        A: { initial: 'a1', states: { a1: { on: { E: go(log, 'a1', '#m.P.A.a1') } } } },
        B: { on: { E: go(log, 'B', '#m.X') } }
      };
      const { value } = send(
        {
          initial: 'P',
          states: {
            P: { type: 'parallel', states: Object.fromEntries([...order].map((k) => [k, regions[k]])) },
            X: {}
          }
        },
        log
      );
      expect(value).toBe('X');
      expect(dos(log).sort()).toEqual(['do B', 'do a1']);
      expect(log.filter((l) => l.startsWith('enter'))).toEqual(['enter m.X']);
    });
  }

  it('two states target the same region', () => {
    const log: string[] = [];
    const { ids } = send(
      {
        initial: 'P',
        states: {
          P: {
            type: 'parallel',
            on: { E: go(log, 'P', '#m.P.Q.B') },
            states: {
              A: {},
              Q: { type: 'parallel', on: { E: go(log, 'Q', '#m.P.Q.B') }, states: { B: {}, C: {} } }
            }
          }
        }
      },
      log
    );
    expect(ids).toEqual(['m', 'm.P', 'm.P.A', 'm.P.Q', 'm.P.Q.B', 'm.P.Q.C']);
    expect(log).toEqual(['do P', 'do Q']);
  });
});

describe('any two or three transitions', () => {
  let seed = 11;
  const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n;

  type Shape = { id: string; type: string; kids: Shape[]; parent?: Shape };
  const shape = (id: string, depth: number, parent?: Shape): Shape => {
    const kind = depth === 0 ? 0 : depth < 3 ? rand(10) : 9;
    const node: Shape = { id, type: kind < 4 ? 'parallel' : kind < 6 ? 'compound' : 'atomic', kids: [], parent };
    if (node.type !== 'atomic') {
      const count = (depth === 0 ? 2 : 1) + rand(2);
      node.kids = [...'abc'].slice(0, count).map((k) => shape(`${id}.${k}`, depth + 1, node));
    }
    return node;
  };
  const flat = (n: Shape): Shape[] => [n, ...n.kids.flatMap(flat)];
  const leaves = (n: Shape): Shape[] =>
    n.type === 'atomic' ? [n] : (n.type === 'parallel' ? n.kids : n.kids.slice(0, 1)).flatMap(leaves);
  const contains = (outer: string, inner: string) => inner.startsWith(`${outer}.`);

  type Move = { target?: string; reenter: boolean };
  const toConfig = (n: Shape, moves: Map<string, Move>, log: string[]): Config => {
    const move = moves.get(n.id);
    return {
      ...(n.type === 'parallel' && { type: 'parallel' }),
      ...(n.type === 'compound' && { initial: 'a' }),
      ...(n.kids.length && {
        states: Object.fromEntries(n.kids.map((k) => [k.id.split('.').pop(), toConfig(k, moves, log)]))
      }),
      ...(move && { on: { E: go(log, n.id, move.target && `#${move.target}`, move.reenter) } })
    };
  };

  const next = (count: number) => {
    for (;;) {
      const P = shape('m.P', 0);
      const states = flat(P);
      const active = leaves(P).flatMap((leaf) => {
        const path = [];
        for (let n: Shape | undefined = leaf; n; n = n.parent) {
          path.push(n.id);
        }
        return [path];
      });
      const ids = [...new Set(active.flat())];
      const moves = new Map<string, Move>();
      for (let i = 0; i < count; i++) {
        const target = rand(8) ? (rand(4) ? states[rand(states.length)].id : 'm.X') : undefined;
        moves.set(ids[rand(ids.length)], { target, reenter: !!target && rand(6) === 0 });
      }
      // the transitions that get selected, in document order of the leaves that select them
      const selected = [...new Set(active.map((path) => path.find((id) => moves.has(id))).filter(Boolean))] as string[];
      if (selected.length === count) {
        const run = (names: string[]) => {
          const log: string[] = [];
          const only = new Map([...moves].filter(([id]) => names.includes(id)));
          const { ids } = send({ initial: 'P', states: { P: toConfig(P, only, log), X: {} } }, log);
          const of = (verb: string) => log.filter((l) => l.startsWith(`${verb} `)).map((l) => l.slice(verb.length + 1));
          return { ids, log, exits: of('exit'), enters: of('enter'), dos: of('do') };
        };
        return { P, moves, selected, run };
      }
    }
  };
  const describeCase = (P: Shape, moves: Map<string, Move>) =>
    `${flat(P).map((n) => `${n.id}:${n.type[0]}`).join(' ')} | ${JSON.stringify([...moves])}`;

  it('two: the one that wins runs as if it were alone, and the rest run together', () => {
    const seen = { dropped: 0, together: 0, either: 0 };
    for (let i = 0; i < 4000; i++) {
      const { P, moves, selected, run } = next(2);
      const [first, second] = selected;
      const solo = { [first]: run([first]), [second]: run([second]) };
      const both = run(selected);
      const winner = contains(first, second) ? second : first;
      const loser = winner === first ? second : first;
      const text = describeCase(P, moves);

      // does `a` exit an active state that `b` targets and would have kept?
      const pulled = (a: string, b: string) => {
        const { target } = moves.get(b)!;
        return (
          target && target !== b && !solo[b].exits.includes(target) && !solo[b].enters.includes(target) &&
          solo[a].exits.includes(target)
        ) ? target : undefined;
      };
      const clash = solo[first].exits.some((id) => solo[second].exits.includes(id));
      const lost = [pulled(first, second), pulled(second, first)].filter(Boolean) as string[];
      if (!clash && lost.length && lost.every((id) => both.exits.includes(id) && both.enters.includes(id)) && both.dos.length === 2) {
        // exited and entered again: running both is as good as dropping one
        seen.either++;
        const all = [...solo[first].enters, ...solo[second].enters];
        expect(lost.every((id) => all.includes(id)), text).toBe(true);
      } else if (clash || lost.length) {
        seen.dropped++;
        expect(both.log, `${text}: only ${winner} should run, not ${loser}`).toEqual(solo[winner].log);
        expect(both.ids, text).toEqual(solo[winner].ids);
      } else {
        seen.together++;
        expect(both.dos, `${text}: both should run`).toEqual([first, second]);
        const union = (key: 'exits' | 'enters') => [...solo[first][key], ...solo[second][key]].sort();
        expect([...both.exits].sort(), text).toEqual(union('exits'));
        expect([...both.enters].sort(), text).toEqual(union('enters'));
      }
    }
    expect(seen.dropped).toBeGreaterThan(200);
    expect(seen.together).toBeGreaterThan(200);
  }, 60_000);

  it('three: the active states always fit together', () => {
    for (let i = 0; i < 4000; i++) {
      const { selected, run } = next(3);
      const { dos: ran } = run(selected); // checks the active states
      expect(ran.length).toBeGreaterThan(0);
    }
  }, 60_000);
});

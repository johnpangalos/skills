/** @jsxImportSource ../ */
// Hidden tests: a list followed by a sibling keeps its elements in place when it's updated
import { JSDOM } from 'jsdom'
import { createPortal, render } from '.'
import { useState } from '../hooks'

let dom: JSDOM
let root: HTMLElement
let moved: Node[]

const spy = (name: 'insertBefore' | 'appendChild') => {
  const proto = dom.window.Node.prototype as any
  const original = proto[name]
  proto[name] = function (node: Node, ...rest: unknown[]) {
    if (node.parentNode) {
      moved.push(node)
    }
    return original.call(this, node, ...rest)
  }
}

beforeEach(() => {
  dom = new JSDOM('<html><body><div id="root"></div></body></html>', { runScripts: 'dangerously' })
  global.document = dom.window.document
  global.HTMLElement = dom.window.HTMLElement
  global.SVGElement = dom.window.SVGElement
  global.Text = dom.window.Text
  root = document.getElementById('root') as HTMLElement
  moved = []
  spy('insertBefore')
  spy('appendChild')
})

const tick = async () => {
  await Promise.resolve()
  await Promise.resolve()
}

const makeList = (initial: string[], wrap?: (item: string) => any) => {
  const handle = { set: (_: string[]) => {} }
  const List = () => {
    const [items, setItems] = useState(initial)
    handle.set = setItems
    return <>{items.map((item) => (wrap ? wrap(item) : <button key={item}>{item}</button>))}</>
  }
  return { List, handle }
}

const layouts: Record<string, (List: any) => any> = {
  'an element after it': (List) => (
    <p>
      <List />
      <span>|</span>
    </p>
  ),
  'elements on both sides': (List) => (
    <p>
      <i>^</i>
      <List />
      <span>|</span>
    </p>
  ),
  'text after it': (List) => (
    <p>
      <List />|
    </p>
  ),
}

for (const [name, layout] of Object.entries(layouts)) {
  describe(`list with ${name}`, () => {
    const setup = (initial: string[]) => {
      const { List, handle } = makeList(initial)
      render(layout(List), root)
      const start = root.textContent!.startsWith('^') ? '^' : ''
      moved = []
      const nodes = Object.fromEntries([...root.querySelectorAll('button')].map((b) => [b.textContent, b]))
      const update = async (items: string[]) => {
        handle.set(items)
        await tick()
        expect(root.textContent).toBe(`${start}${items.join('')}|`)
        for (const b of root.querySelectorAll('button')) {
          const before = nodes[b.textContent!]
          if (before) {
            expect(b).toBe(before) // keyed elements are reused
          }
        }
      }
      return { nodes, update }
    }

    it('appending keeps the focus and moves nothing', async () => {
      const { nodes, update } = setup(['a', 'b'])
      for (const focused of ['a', 'b']) {
        nodes[focused].focus()
        expect(document.activeElement).toBe(nodes[focused])
        await update(focused === 'a' ? ['a', 'b', 'c'] : ['a', 'b', 'c', 'd', 'e'])
        expect(document.activeElement).toBe(nodes[focused])
      }
      expect(moved).toEqual([])
    })

    it('an update that changes nothing in the list moves nothing', async () => {
      const { update } = setup(['a', 'b', 'c'])
      await update(['a', 'b', 'c'])
      expect(moved).toEqual([])
    })

    it('removing the last item keeps the focus and moves nothing', async () => {
      const { nodes, update } = setup(['a', 'b', 'c'])
      nodes.a.focus()
      await update(['a', 'b'])
      expect(document.activeElement).toBe(nodes.a)
      expect(moved).toEqual([])
    })

    it('removing the first item moves nothing', async () => {
      const { nodes, update } = setup(['a', 'b', 'c'])
      nodes.c.focus()
      await update(['b', 'c'])
      expect(document.activeElement).toBe(nodes.c)
      expect(moved).toEqual([])
    })

    it('filling an empty list, emptying it and filling it again', async () => {
      const { update } = setup([])
      await update(['a', 'b'])
      await update([])
      await update(['c'])
      await update(['c', 'd'])
      expect(moved).toEqual([])
    })

    it('any reorder, insert and removal gives the right order', async () => {
      let seed = 7
      const rand = (n: number) => (seed = (seed * 48271) % 2147483647) % n
      const shuffle = (xs: string[]) => {
        const out = [...xs]
        for (let i = out.length - 1; i > 0; i--) {
          const j = rand(i + 1)
          ;[out[i], out[j]] = [out[j], out[i]]
        }
        return out
      }
      const { update } = setup([])
      for (let i = 0; i < 400; i++) {
        await update(shuffle([...'abcdefgh']).slice(0, rand(9)))
      }
    })
  })
}

it('appending to two lists side by side keeps the focus in both', async () => {
  const one = makeList(['a', 'b'])
  const two = makeList(['x', 'y'])
  render(
    <p>
      <one.List />
      <two.List />
      <span>|</span>
    </p>,
    root
  )
  moved = []
  const [a, , x] = root.querySelectorAll('button')
  a.focus()
  one.handle.set(['a', 'b', 'c'])
  await tick()
  expect(document.activeElement).toBe(a)
  x.focus()
  two.handle.set(['x', 'y', 'z'])
  await tick()
  expect(document.activeElement).toBe(x)
  expect(root.textContent).toBe('abcxyz|')
  expect(moved).toEqual([])
})

it('items that are components with several elements', async () => {
  const Pair = ({ item }: { item: string }) => (
    <>
      <button>{item}</button>
      <em>.</em>
    </>
  )
  const { List, handle } = makeList(['a', 'b'], (item) => <Pair key={item} item={item} />)
  render(
    <p>
      <List />
      <span>|</span>
    </p>,
    root
  )
  moved = []
  const [a] = root.querySelectorAll('button')
  a.focus()
  handle.set(['a', 'b', 'c'])
  await tick()
  expect(root.textContent).toBe('a.b.c.|')
  expect(document.activeElement).toBe(a)
  expect(moved).toEqual([])
})

it('a portal in the list', async () => {
  const target = document.createElement('div')
  document.body.appendChild(target)
  const Item = ({ item }: { item: string }) => (
    <>
      {createPortal(<u>{item}</u>, target)}
      <button>{item}</button>
    </>
  )
  const { List, handle } = makeList(['a', 'b'], (item) => <Item key={item} item={item} />)
  render(
    <p>
      <List />
      <span>|</span>
    </p>,
    root
  )
  moved = []
  const [a] = root.querySelectorAll('button')
  a.focus()
  handle.set(['a', 'b', 'c'])
  await tick()
  expect(root.textContent).toBe('abc|')
  expect(target.textContent).toBe('abc')
  expect(document.activeElement).toBe(a)
})

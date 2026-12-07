// Tiebreaker probes for comp0-autofocus: the edges the blind judges reproduced to separate builds
// that all pass the hidden tests. probe.sh copies this into packages/react/src/ and removes it.
// Each test name starts with the probe id.
import { act, useEffect, useState } from "react";
import { userEvent } from "vitest/browser";
import { afterEach, describe, expect, it } from "vitest";
import {
  BusyRegion,
  Dialog,
  DialogContent,
  DialogTrigger,
  FloatingPanel,
  FloatingPanelGroup,
  FloatingPanelSurface,
  FloatingPanelTrigger,
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "./index.js";
import { cleanupRoots, render } from "../test/render.js";

const active = () =>
  (document.activeElement as HTMLElement | null)?.getAttribute("aria-label") ??
  document.activeElement?.textContent?.trim();

function button(name: string) {
  return [...document.querySelectorAll<HTMLElement>("button")].find(
    (b) => b.textContent?.trim() === name,
  )!;
}
async function click(name: string) {
  await act(async () => userEvent.click(button(name)));
}
async function escape() {
  await act(async () => userEvent.keyboard("{Escape}"));
}

/* oxlint-disable jsx-a11y/no-autofocus -- autoFocus is the contract under test */
const dialog = (body: React.ReactNode) => (
  <Dialog>
    <DialogTrigger>Open</DialogTrigger>
    <DialogContent aria-label="D">{body}</DialogContent>
  </Dialog>
);
const popover = (body: React.ReactNode) => (
  <Popover>
    <PopoverTrigger>Open</PopoverTrigger>
    <PopoverContent aria-label="P">{body}</PopoverContent>
  </Popover>
);
const panel = (body: React.ReactNode, props: Record<string, unknown> = {}) => (
  <FloatingPanelGroup as="div">
    <FloatingPanel {...props}>
      <FloatingPanelTrigger>Open</FloatingPanelTrigger>
      <FloatingPanelSurface aria-label="F">{body}</FloatingPanelSurface>
    </FloatingPanel>
  </FloatingPanelGroup>
);
const shells = { dialog, popover, panel };

function Remountable() {
  const [k, setK] = useState(0);
  return (
    <>
      <button type="button" onClick={() => setK((n) => n + 1)}>
        Remount
      </button>
      <input key={k} aria-label="Name" autoFocus />
    </>
  );
}

function MountsLater() {
  const [show, setShow] = useState(false);
  useEffect(() => setShow(true), []);
  return (
    <>
      <button type="button">First</button>
      {show && <input aria-label="Name" autoFocus />}
    </>
  );
}

describe("comp0-autofocus probes", () => {
  afterEach(() => cleanupRoots());

  for (const [name, shell] of Object.entries(shells)) {
    it(`two_autofocus_first_wins_${name}: the first autoFocus control in order wins`, async () => {
      const { unmount } = render(
        shell(
          <>
            <button type="button">First</button>
            <input aria-label="A" autoFocus />
            <input aria-label="B" autoFocus />
          </>,
        ),
      );
      await click("Open");
      expect(active()).toBe("A");
      unmount();
    });

    it(`disabled_autofocus_skipped_${name}: a disabled autoFocus control is skipped`, async () => {
      const { unmount } = render(
        shell(
          <>
            <button type="button">First</button>
            <input aria-label="Off" disabled autoFocus />
            <input aria-label="Name" autoFocus />
          </>,
        ),
      );
      await click("Open");
      expect(active()).toBe("Name");
      unmount();
    });

    it(`tabindex_target_${name}: autoFocus on a tabIndex=-1 element focuses it`, async () => {
      const { unmount } = render(
        shell(
          <>
            <button type="button">First</button>
            <div aria-label="Target" tabIndex={-1} autoFocus>
              x
            </div>
          </>,
        ),
      );
      await click("Open");
      expect(active()).toBe("Target");
      unmount();
    });

    it(`unfocusable_falls_back_${name}: autoFocus on an element that can't take focus still moves focus into the overlay`, async () => {
      const { unmount } = render(
        shell(
          <>
            <div autoFocus>Plain</div>
            <button type="button">First</button>
          </>,
        ),
      );
      await click("Open");
      expect(active()).not.toBe("Open");
      expect(document.activeElement).not.toBe(document.body);
      unmount();
    });

    it(`remount_then_reopen_${name}: an autoFocus control remounted while open still wins on reopen`, async () => {
      const { unmount } = render(shell(<Remountable />));
      await click("Open");
      await click("Remount");
      await escape();
      await act(async () => button("Open").focus());
      await click("Open");
      expect(active()).toBe("Name");
      unmount();
    });

    it(`mounted_while_closed_${name}: an autoFocus control a child mounts by its own state while closed wins on open`, async () => {
      const { unmount } = render(shell(<MountsLater />));
      await act(async () => {});
      await click("Open");
      expect(active()).toBe("Name");
      unmount();
    });
  }

  it("popover_disabled_first_unchanged: without autoFocus, a disabled first control keeps today's first focus", async () => {
    const { unmount } = render(
      popover(
        <>
          <button type="button" disabled>
            Dis
          </button>
          <button type="button">B1</button>
        </>,
      ),
    );
    await click("Open");
    expect(active()).toBe("Open");
    unmount();
  });

  it("busy_defaultopen_panel: a defaultOpen panel in a busy region leaves focus alone", async () => {
    const { unmount } = render(
      <>
        <input aria-label="Outside" />
        <BusyRegion busy>{panel(<input aria-label="Name" autoFocus />, { defaultOpen: true })}</BusyRegion>
      </>,
    );
    await act(async () => (document.querySelector('[aria-label="Outside"]') as HTMLElement).focus());
    await act(async () => {});
    expect(active()).toBe("Outside");
    unmount();
  });
});

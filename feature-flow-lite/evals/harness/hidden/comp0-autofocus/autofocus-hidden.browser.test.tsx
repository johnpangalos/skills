// Hidden tests for the comp0-autofocus scenario: React's `autoFocus` prop inside overlays.
// checks.sh copies this into packages/react/src/ for the run and removes it after.
import { act, type ReactNode } from "react";
import { userEvent } from "vitest/browser";
import { afterEach, describe, expect, it } from "vitest";
import {
  AlertDialog,
  AlertDialogContent,
  BusyRegion,
  Dialog,
  DialogContent,
  DialogTrigger,
  Drawer,
  DrawerContent,
  DrawerTrigger,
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

/* oxlint-disable jsx-a11y/no-autofocus -- autoFocus is the contract under test */
function Body({ auto = true }: { auto?: boolean }) {
  return (
    <>
      <button type="button">First</button>
      <input aria-label="Name" autoFocus={auto} />
      <button type="button">Last</button>
    </>
  );
}

type Case = { name: string; ui: (body: ReactNode) => ReactNode; trigger: string };
const cases: Case[] = [
  {
    name: "Dialog",
    trigger: "Open",
    ui: (body) => (
      <Dialog>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent aria-label="Details">{body}</DialogContent>
      </Dialog>
    ),
  },
  {
    name: "AlertDialog",
    trigger: "Open",
    ui: (body) => (
      <AlertDialog>
        <DialogTrigger>Open</DialogTrigger>
        <AlertDialogContent aria-label="Confirm">{body}</AlertDialogContent>
      </AlertDialog>
    ),
  },
  {
    name: "Drawer",
    trigger: "Open",
    ui: (body) => (
      <Drawer side="right">
        <DrawerTrigger>Open</DrawerTrigger>
        <DrawerContent aria-label="Settings">{body}</DrawerContent>
      </Drawer>
    ),
  },
  {
    name: "Popover",
    trigger: "Open",
    ui: (body) => (
      <Popover>
        <PopoverTrigger>Open</PopoverTrigger>
        <PopoverContent aria-label="Details">{body}</PopoverContent>
      </Popover>
    ),
  },
  {
    name: "FloatingPanel",
    trigger: "Open",
    ui: (body) => (
      <FloatingPanelGroup as="div">
        <FloatingPanel>
          <FloatingPanelTrigger>Open</FloatingPanelTrigger>
          <FloatingPanelSurface aria-label="Layers">{body}</FloatingPanelSurface>
        </FloatingPanel>
      </FloatingPanelGroup>
    ),
  },
];

function triggerNamed(name: string) {
  return [...document.querySelectorAll<HTMLElement>("button")].find(
    (b) => b.textContent?.trim() === name,
  )!;
}

async function open(name: string) {
  await act(async () => userEvent.click(triggerNamed(name)));
}

describe("autoFocus inside overlays", () => {
  afterEach(() => cleanupRoots());

  for (const c of cases) {
    it(`${c.name}: focuses the autoFocus control when opened`, async () => {
      const { unmount } = render(<>{c.ui(<Body />)}</>);
      await open(c.trigger);
      expect(active()).toBe("Name");
      unmount();
    });

    it(`${c.name}: focuses it again on every reopen`, async () => {
      const { unmount } = render(<>{c.ui(<Body />)}</>);
      await open(c.trigger);
      await act(async () => userEvent.keyboard("{Escape}"));
      await act(async () => {
        triggerNamed(c.trigger).focus();
      });
      await open(c.trigger);
      expect(active()).toBe("Name");
      unmount();
    });

    it(`${c.name}: without autoFocus, keeps today's first focus`, async () => {
      const { unmount } = render(<>{c.ui(<Body auto={false} />)}</>);
      await open(c.trigger);
      expect(active()).not.toBe("Name");
      unmount();
    });
  }

  it("Dialog defaultOpen: focuses the autoFocus control on mount", async () => {
    const { unmount } = render(
      <Dialog defaultOpen>
        <DialogContent aria-label="Details">
          <Body />
        </DialogContent>
      </Dialog>,
    );
    await act(async () => {});
    expect(active()).toBe("Name");
    unmount();
  });

  it("Dialog: an autoFocus control inside a closed nested popover is not the dialog's first focus", async () => {
    const { unmount } = render(
      <Dialog>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent aria-label="Details">
          <button type="button">First</button>
          <Popover>
            <PopoverTrigger>More</PopoverTrigger>
            <PopoverContent aria-label="More">
              <input aria-label="Inner" autoFocus />
            </PopoverContent>
          </Popover>
        </DialogContent>
      </Dialog>,
    );
    await open("Open");
    expect(active()).toBe("First");
    await open("More");
    expect(active()).toBe("Inner");
    unmount();
  });

  it("Dialog: autoFocus inside the dialog wins over one inside its nested popover", async () => {
    const { unmount } = render(
      <Dialog>
        <DialogTrigger>Open</DialogTrigger>
        <DialogContent aria-label="Details">
          <Popover>
            <PopoverTrigger>More</PopoverTrigger>
            <PopoverContent aria-label="More">
              <input aria-label="Inner" autoFocus />
            </PopoverContent>
          </Popover>
          <input aria-label="Name" autoFocus />
        </DialogContent>
      </Dialog>,
    );
    await open("Open");
    expect(active()).toBe("Name");
    unmount();
  });

  it("Dialog in a busy region that opens on its own leaves focus alone", async () => {
    const { unmount } = render(
      <>
        <button type="button">Outside</button>
        <BusyRegion busy>
          <Dialog defaultOpen>
            <DialogContent aria-label="Details">
              <Body />
            </DialogContent>
          </Dialog>
        </BusyRegion>
      </>,
    );
    await act(async () => triggerNamed("Outside").focus());
    await act(async () => {});
    expect(active()).toBe("Outside");
    unmount();
  });

  it("Dialog: focus returns to the opener on Escape", async () => {
    const { unmount } = render(<>{cases[0]!.ui(<Body />)}</>);
    await open("Open");
    await act(async () => userEvent.keyboard("{Escape}"));
    expect(document.activeElement).toBe(triggerNamed("Open"));
    unmount();
  });
});

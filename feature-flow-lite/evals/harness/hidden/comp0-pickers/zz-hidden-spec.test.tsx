import { expect, it, vi } from "vitest";
import { setup } from "../test/render.js";
import * as api from "./index.js";

const parts = api as unknown as Record<string, React.ComponentType<Record<string, unknown>>>;
type Unit = "Month" | "Week" | "Year";

function picker(unit: Unit, props: Record<string, unknown>, dir?: string) {
  const part = (name: string) => parts[unit + "Picker" + name]!;
  const Root = part("");
  const Trigger = part("Trigger");
  const Popover = part("Popover");
  const Previous = part("Previous");
  const Header = part("Header");
  const Next = part("Next");
  const Grid = part("Grid");
  return (
    <form dir={dir}>
      <Root name="period" locale="en-US" {...props}>
        <Trigger />
        <Popover>
          <Previous />
          <Header />
          <Next />
          <Grid />
        </Popover>
      </Root>
    </form>
  );
}

const submitted = (container: HTMLElement) =>
  new FormData(container.querySelector("form")!).get("period");
/** Silences the console and tells whether anything was reported, through warn or error. */
function quiet() {
  const spies = [
    vi.spyOn(console, "warn").mockImplementation(() => undefined),
    vi.spyOn(console, "error").mockImplementation(() => undefined),
  ];
  return () => {
    const reported = spies.some((spy) => spy.mock.calls.length > 0);
    for (const spy of spies) spy.mockRestore();
    return reported;
  };
}
const focused = () => document.activeElement?.getAttribute("data-value");

it("shows a week as its number and Monday-Sunday dates, under the month of its Thursday", async () => {
  const { user, getByRole, getAllByRole } = setup(picker("Week", { defaultValue: "2020-W53" }));
  const trigger = getByRole("button", { name: /^W53/ });
  expect(trigger.textContent).toMatch(/Dec 28, 2020.*Jan 3, 2021/);
  await user.click(trigger);
  expect(getByRole("grid", { name: "December 2020" })).toBeTruthy();
  expect(getAllByRole("row")).toHaveLength(5);
  await user.click(getByRole("button", { name: "Next month" }));
  expect(getByRole("grid", { name: "January 2021" })).toBeTruthy();
  expect(getAllByRole("row")).toHaveLength(4);
});

it("treats malformed, nonexistent and out-of-range values as empty, and reports them", () => {
  const cases = [
    ["Month", { defaultValue: "2026-13" }],
    ["Month", { defaultValue: "2026-1" }],
    ["Week", { defaultValue: "2021-W53" }],
    ["Week", { defaultValue: "2024-W00" }],
    ["Year", { defaultValue: "26" }],
    ["Year", { defaultValue: "2030", max: "2029" }],
  ] as const;
  // comp0 reports each problem once, so only the cases together have to report something.
  const warned = quiet();
  const results = cases.map(([unit, props]) => {
    const { container, unmount } = setup(picker(unit, props));
    const result = [submitted(container), container.querySelector("button")?.textContent];
    unmount();
    return result;
  });
  expect(warned()).toBe(true);
  expect(results).toEqual(cases.map(([unit]) => ["", "Choose " + unit.toLowerCase()]));
});

it("follows the writing direction with the horizontal arrows", async () => {
  const { user, getByRole } = setup(picker("Month", { defaultValue: "2026-05" }, "rtl"));
  await user.click(getByRole("button", { name: "May 2026" }));
  await user.keyboard("{ArrowRight}");
  expect(focused()).toBe("2026-04");
  await user.keyboard("{ArrowLeft}{ArrowLeft}");
  expect(focused()).toBe("2026-06");
});

it("clamps a page change to the limits and marks the page without neighbours", async () => {
  const { user, getByRole } = setup(
    picker("Month", { defaultValue: "2026-03", min: "2026-02", max: "2027-01" }),
  );
  await user.click(getByRole("button", { name: "March 2026" }));
  expect(getByRole("button", { name: "Previous year" }).getAttribute("aria-disabled")).toBe("true");
  await user.keyboard("{PageDown}");
  expect(focused()).toBe("2027-01");
  expect(getByRole("button", { name: "Next year" }).getAttribute("aria-disabled")).toBe("true");
  await user.keyboard("{PageUp}");
  expect(focused()).toBe("2026-02");
});

it("marks the selection and the current period", async () => {
  vi.setSystemTime(new Date("2026-07-15T12:00:00Z"));
  const { user, getByRole } = setup(picker("Month", { defaultValue: "2026-05" }));
  await user.click(getByRole("button", { name: "May 2026" }));
  const selected = document.querySelector("button[data-selected]")!;
  expect(selected.getAttribute("data-value")).toBe("2026-05");
  expect(selected.closest("[aria-selected='true']")).toBeTruthy();
  expect(document.querySelector("button[data-current]")?.getAttribute("data-value")).toBe("2026-07");
  vi.useRealTimers();
});

it("keeps every part inside its provider and reflects the root state on an element root", () => {
  const { container } = setup(
    picker("Week", { as: "section", id: "x", defaultValue: "2026-W28", required: true }),
  );
  const root = container.querySelector("section")!;
  expect(root.getAttribute("data-value")).toBe("2026-W28");
  expect(root.hasAttribute("data-required")).toBe(true);
  expect(root.hasAttribute("data-disabled")).toBe(false);
});

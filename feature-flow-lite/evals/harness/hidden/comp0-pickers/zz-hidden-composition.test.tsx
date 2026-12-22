import { expect, it, vi } from "vitest";
import { setup } from "../test/render.js";
import {
  Label,
  MonthPicker,
  MonthPickerTrigger,
  MonthPickerPopover,
  MonthPickerGrid,
  YearPicker,
  YearPickerTrigger,
  YearPickerPopover,
  YearPickerGrid,
  YearPickerNext,
  YearPickerPrevious,
  YearPickerHeader,
  WeekPicker,
  WeekPickerTrigger,
  WeekPickerPopover,
  WeekPickerGrid,
} from "./index.js";

it("keeps a controlled month, navigates only within bounds and excludes disabled fields from the form", async () => {
  const change = vi.fn();
  const { user, getByRole, container } = setup(
    <form>
      <MonthPicker
        name="billing"
        locale="en-US"
        value="2026-03"
        min="2026-02"
        max="2026-06"
        onChange={change}
      >
        <Label>Billing</Label>
        <MonthPickerTrigger />
        <MonthPickerPopover>
          <MonthPickerGrid />
        </MonthPickerPopover>
      </MonthPicker>
      <YearPicker name="cutoff" disabled defaultValue="2023">
        <YearPickerTrigger />
      </YearPicker>
    </form>,
  );
  // Upstream looks the trigger up by name. jsdom computes a wrong name for a button that lists itself
  // in aria-labelledby, which is valid, so zz-hidden-name checks the name in Chromium instead.
  const trigger = container.querySelector<HTMLElement>("button[aria-haspopup='dialog']")!;
  expect(trigger.textContent).toContain("March 2026");
  await user.click(trigger);
  expect(getByRole("button", { name: "January 2026" }).hasAttribute("disabled")).toBe(true);
  expect(change).not.toHaveBeenCalled();
  await user.keyboard("{Home}{ArrowLeft}{Enter}");
  expect(change).toHaveBeenCalledExactlyOnceWith("2026-02");
  expect([...new FormData(container.querySelector("form")!)]).toEqual([["billing", "2026-03"]]);
  expect(document.activeElement).toBe(trigger);
});

it("resets an externally associated picker and submits a single ISO week", async () => {
  const { user, container, getByRole } = setup(
    <>
      <form id="planner">
        <button type="reset">Reset</button>
      </form>
      <WeekPicker name="shift" form="planner" defaultValue="2020-W53">
        <WeekPickerTrigger />
        <WeekPickerPopover>
          <WeekPickerGrid />
        </WeekPickerPopover>
      </WeekPicker>
    </>,
  );
  const form = container.querySelector("form")!;
  await user.click(getByRole("button", { name: /W53/ }));
  await user.keyboard("{ArrowDown}{Enter}");
  expect([...new FormData(form)]).toEqual([["shift", "2021-W01"]]);
  await user.click(getByRole("button", { name: "Reset" }));
  expect(new FormData(form).get("shift")).toBe("2020-W53");
});

it("keeps navigation separate from selection and recovers the committed year on reopen", async () => {
  const change = vi.fn();
  const { user, getByRole } = setup(
    <YearPicker defaultValue="2027" max="2030" onChange={change}>
      <YearPickerTrigger />
      <YearPickerPopover>
        <YearPickerPrevious />
        <YearPickerHeader />
        <YearPickerNext />
        <YearPickerGrid />
      </YearPickerPopover>
    </YearPicker>,
  );
  const trigger = getByRole("button", { name: "2027" });
  await user.click(trigger);
  const next = getByRole("button", { name: "Next 12 years" });
  await user.click(next);
  expect(document.activeElement).toBe(next);
  expect(next.getAttribute("aria-disabled")).toBe("true");
  await user.keyboard("{Tab}");
  expect(document.activeElement?.textContent).toBe("2030");
  await user.keyboard("{Escape}");
  expect(change).not.toHaveBeenCalled();
  await user.click(trigger);
  expect(document.activeElement?.textContent).toBe("2027");
  await user.keyboard("{PageDown}{Home} ");
  expect(change).toHaveBeenCalledExactlyOnceWith("2029");
});

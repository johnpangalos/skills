import { page, type Locator } from "vitest/browser";
import {
  describeApg,
  expectFocus,
  expectNamed,
  expectOneTabStop,
  press,
  type Pattern,
} from "../test/apg/harness.js";
import { disclosure } from "../test/apg/patterns/disclosure.js";
import { WeekPicker, WeekPickerTrigger, WeekPickerPopover, WeekPickerGrid } from "./index.js";

describeApg("WeekPicker", disclosure, {
  ui: (
    <WeekPicker>
      <WeekPickerTrigger />
      <WeekPickerPopover>
        <WeekPickerGrid />
      </WeekPickerPopover>
    </WeekPicker>
  ),
  subject: {
    button: page.getByRole("button", { name: "Choose week" }),
    content: page.getByRole("dialog", { name: "Choose week" }),
  },
});

const weekGrid = {
  title: "Weekly calendar grid",
  path: "grid",
  checks: {
    "provides one tab stop for the entire named calendar": async ({ grid, week }) => {
      await expectNamed(grid);
      await expectFocus(week(53));
      await expectOneTabStop([grid]);
    },
    "Down and Up move one week across ISO years": async ({ week }) => {
      await press("{ArrowDown}");
      await expectFocus(week(1));
      await press("{ArrowUp}");
      await expectFocus(week(53));
    },
    "Home and End span the visible weeks": async ({ week }) => {
      await press("{Home}");
      await expectFocus(week(49));
      await press("{End}");
      await expectFocus(week(53));
    },
    "Page Down keeps the row when available and clamps to the last week otherwise": async ({
      week,
    }) => {
      await press("{PageDown}");
      await expectFocus(week(4));
    },
  },
} satisfies Pattern<{ grid: Locator; week: (n: number) => Locator }>;

describeApg("WeekPickerGrid", weekGrid, {
  ui: (
    <WeekPicker defaultOpen defaultValue="2020-W53" locale="en-US">
      <WeekPickerPopover>
        <WeekPickerGrid />
      </WeekPickerPopover>
    </WeekPicker>
  ),
  subject: {
    grid: page.getByRole("grid"),
    week: (n: number) =>
      // "W1" or "W01": the prompt only shows a two-digit week
      page.getByRole("button", { name: new RegExp("^W0?" + n + "\\b") }),
  },
});

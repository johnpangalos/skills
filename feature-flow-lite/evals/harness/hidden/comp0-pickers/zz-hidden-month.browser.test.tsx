import { page } from "vitest/browser";
import { describeApg } from "../test/apg/harness.js";
import { grid } from "../test/apg/patterns/grid.js";
import { disclosure } from "../test/apg/patterns/disclosure.js";
import { MonthPicker, MonthPickerTrigger, MonthPickerPopover, MonthPickerGrid } from "./index.js";

describeApg("MonthPicker", disclosure, {
  ui: (
    <MonthPicker>
      <MonthPickerTrigger />
      <MonthPickerPopover>
        <MonthPickerGrid />
      </MonthPickerPopover>
    </MonthPicker>
  ),
  subject: {
    button: page.getByRole("button", { name: "Choose month" }),
    content: page.getByRole("dialog", { name: "Choose month" }),
  },
});

const cells = Array.from({ length: 12 }, (_, index) =>
  page.getByRole("button", {
    name: new Intl.DateTimeFormat("en-US", {
      month: "long",
      year: "numeric",
      timeZone: "UTC",
    }).format(Date.UTC(2026, index, 1)),
    exact: true,
  }),
);

describeApg("MonthPickerGrid", grid, {
  ui: (
    <MonthPicker defaultOpen defaultValue="2026-01" locale="en-US">
      <MonthPickerPopover>
        <MonthPickerGrid />
      </MonthPickerPopover>
    </MonthPicker>
  ),
  subject: {
    grid: page.getByRole("grid"),
    cells: [cells.slice(0, 3), cells.slice(3, 6), cells.slice(6, 9), cells.slice(9)],
  },
});

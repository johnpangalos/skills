import { page } from "vitest/browser";
import { describeApg } from "../test/apg/harness.js";
import { grid } from "../test/apg/patterns/grid.js";
import { disclosure } from "../test/apg/patterns/disclosure.js";
import { YearPicker, YearPickerTrigger, YearPickerPopover, YearPickerGrid } from "./index.js";

describeApg("YearPicker", disclosure, {
  ui: (
    <YearPicker>
      <YearPickerTrigger />
      <YearPickerPopover>
        <YearPickerGrid />
      </YearPickerPopover>
    </YearPicker>
  ),
  subject: {
    button: page.getByRole("button", { name: "Choose year" }),
    content: page.getByRole("dialog", { name: "Choose year" }),
  },
});

const cells = Array.from({ length: 12 }, (_, index) =>
  page.getByRole("button", { name: String(2017 + index), exact: true }),
);

describeApg("YearPickerGrid", grid, {
  ui: (
    <YearPicker defaultOpen defaultValue="2017" locale="en-US">
      <YearPickerPopover>
        <YearPickerGrid />
      </YearPickerPopover>
    </YearPicker>
  ),
  subject: {
    grid: page.getByRole("grid"),
    cells: [cells.slice(0, 3), cells.slice(3, 6), cells.slice(6, 9), cells.slice(9)],
  },
});

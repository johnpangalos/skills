import { expect, it } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "../test/render.js";
import { expectNoAxeViolations } from "../test/axe.js";
import {
  Label,
  MonthPicker,
  MonthPickerGrid,
  MonthPickerPopover,
  MonthPickerTrigger,
} from "./index.js";

it("sends invalid focus to the trigger and submits the month chosen with the keyboard", async () => {
  const { container, unmount } = render(
    <form onSubmit={(event) => event.preventDefault()}>
      <MonthPicker required name="month" locale="en-US" min="2026-07" max="2026-07">
        <Label>First month (required)</Label>
        <MonthPickerTrigger />
        <MonthPickerPopover>
          <MonthPickerGrid />
        </MonthPickerPopover>
      </MonthPicker>
      <button type="submit">Continue</button>
    </form>,
  );
  const form = container.querySelector("form")!;
  const trigger = page.getByRole("button", { name: /First month/ });
  await page.getByRole("button", { name: "Continue" }).click();
  await expect.element(trigger).toHaveFocus();
  expect(form.checkValidity()).toBe(false);
  await userEvent.keyboard("{Enter}");
  await expect.element(page.getByRole("button", { name: "July 2026" })).toHaveFocus();
  await expectNoAxeViolations(document.body, "required month picker");
  await userEvent.keyboard("{Enter}");
  await expect.element(trigger).toHaveFocus();
  expect(form.checkValidity()).toBe(true);
  expect([...new FormData(form)]).toEqual([["month", "2026-07"]]);
  unmount();
});

import { expect, it } from "vitest";
import { page } from "vitest/browser";
import { createRoot } from "react-dom/client";
import { Label, MonthPicker, MonthPickerTrigger, WeekPicker, WeekPickerTrigger, YearPicker, YearPickerTrigger } from "./index.js";
it("names each trigger after its Label and then its text", async () => {
  const el = document.createElement("div"); document.body.append(el);
  createRoot(el).render(<><MonthPicker locale="en-US" defaultValue="2026-03"><Label>Billing</Label><MonthPickerTrigger /></MonthPicker>
  <WeekPicker locale="en-US"><Label>Wk</Label><WeekPickerTrigger /></WeekPicker><YearPicker defaultValue="2026"><Label>Yr</Label><YearPickerTrigger /></YearPicker></>);
  await expect.element(page.getByRole("button", { name: "Billing March 2026", exact: true })).toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Wk Choose week", exact: true })).toBeInTheDocument();
  await expect.element(page.getByRole("button", { name: "Yr 2026", exact: true })).toBeInTheDocument();
});

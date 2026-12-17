import assert from "node:assert/strict";

export function watchTooltipWarnings(page) {
  const tooltipWarnings = [];
  page.on("console", (message) => {
    if (
      /Tooltip is changing from (?:uncontrolled to controlled|controlled to uncontrolled)/.test(
        message.text(),
      )
    ) {
      tooltipWarnings.push(message.text());
    }
  });
  return () => assert.deepEqual(tooltipWarnings, []);
}

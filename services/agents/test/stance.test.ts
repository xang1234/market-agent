import assert from "node:assert/strict";
import test from "node:test";

import { statesStance } from "../src/stance.ts";

test("an inference states a stance in an always-stance word, a price target action, or buy, sell or hold as a rating", () => {
  const stance = [
    "This is a buy.", "It is a strong sell.", "The shares carry a buy rating.", "Analysts rated hold the stock.", "The stock is rated by its brokers as a hold.",
    "We recommend buying the shares.", "The recommendation of sell stands.", "Our view is overweight.", "It should outperform.", "High conviction.",
    "An upgrade is due.", "A downgrade is due.", "Analysts raised their price target.", "A price target cut followed.",
  ];
  const fact = [
    "Customers buy in bulk.", "Customers buy the devices in bulk.", "Wholesale partners sell through to retailers.", "Institutional investors hold most of the shares.",
    "The buy-side holds the shares.", "Strong sell-through lifted revenue.", "Analyst price targets are on file.", "Its credit rating is investment grade.",
  ];
  assert.deepEqual(stance.filter((text) => !statesStance(text)), []);
  assert.deepEqual(fact.filter(statesStance), []);
});

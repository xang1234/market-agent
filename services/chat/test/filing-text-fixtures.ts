// Synthetic 10-K HTML for the filing text tests: each analyst item long enough for the section locator to keep.
const filler = (topic: string) => Array.from({ length: 12 }, (_, n) => `<p>Paragraph ${n + 1} on ${topic} describes the ordinary course of the business in plain terms for the reader.</p>`).join("");

export function tenKHtml(risks: ReadonlyArray<string>): string {
  return [
    "<html><body>",
    "<p>Item 1. Business</p>", "<p>We design accelerated computing platforms sold to data center operators.</p>", filler("the business"),
    "<p>Item 1A. Risk Factors</p>", ...risks.map((risk) => `<p>${risk}</p>`), filler("risk management"),
    "<p>Item 7. Management's Discussion and Analysis of Financial Condition and Results of Operations</p>",
    "<p>Data center revenue grew on demand for our accelerators, while gaming revenue declined.</p>", filler("results of operations"),
    "<p>Item 7A. Quantitative and Qualitative Disclosures About Market Risk</p>", filler("interest rate and foreign exchange exposure"),
    "<p>Item 8. Financial Statements and Supplementary Data</p>", filler("the statements"),
    "<p>Note 5 - Debt</p>",
    "<p>Our senior notes mature between 2028 and 2060. Future principal payments on long-term debt are $1.0 billion in 2028 and $3.5 billion thereafter.</p>",
    "<p>Note 6 - Leases</p>",
    "<p>Our operating lease liabilities were $2.1 billion, with a weighted-average remaining lease term of 7 years for right-of-use assets.</p>",
    filler("the notes"),
    "<p>Item 9. Changes in and Disagreements with Accountants on Accounting and Financial Disclosure</p>", "<p>None.</p>",
    "</body></html>",
  ].join("\n");
}

export const RISKS_2025 = [
  "We depend on third-party foundries to manufacture our wafers, and capacity constraints at those foundries could limit our supply.",
  "Export controls on shipments to China restrict sales of our accelerators to customers there.",
];
export const RISKS_2026 = [
  "We depend on third-party foundries to manufacture our wafers, and capacity constraints at those foundries could limit our supply.",
  "Export controls on shipments to China, Saudi Arabia and the United Arab Emirates restrict sales of our accelerators and networking products.",
  "A small number of hyperscale customers accounts for a large share of our revenue, and the loss of one would reduce it.",
];

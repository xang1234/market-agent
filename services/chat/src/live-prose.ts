import type { ChatTurnEmit } from "./coordinator.ts";

const TAG = /^\[\s*[FDCP]\d+(?:\s*,\s*[FDCP]\d+)*\s*\]$/u;
const TAG_SO_FAR = /^\[\s*(?:[FDCP]\d+\s*,\s*)*(?:[FDCP](?:\d+\s*)?)?$/u;
const TRAILING_SPACES = /[ \t]*$/u;
const NO_SPACE_BEFORE = /^[\s.,;:!?)]/u;

export function readyProse(text: string): { ready: string; held: string } {
  let ready = "";
  let rest = text;
  for (;;) {
    const open = rest.indexOf("[");
    const before = open === -1 ? rest : rest.slice(0, open);
    const spaces = TRAILING_SPACES.exec(before)![0];
    ready += before.slice(0, before.length - spaces.length);
    if (open === -1) return { ready, held: spaces };
    const bracket = rest.slice(open);
    const close = bracket.indexOf("]");
    if (close === -1 ? TAG_SO_FAR.test(bracket) : TAG.test(bracket.slice(0, close + 1))) {
      const after = bracket.slice(close + 1);
      if (close === -1 || after === "") return { ready, held: spaces + bracket };
      rest = (NO_SPACE_BEFORE.test(after) ? "" : spaces) + after;
      continue;
    }
    ready += `${spaces}[`;
    rest = bracket.slice(1);
  }
}

// heading: what the block's header needs from its first token, read when the block begins (a Pod IC memo's opinion header, ADR 0007).
export function liveProse(emit: ChatTurnEmit, blockId: string, heading: () => Record<string, unknown> = () => ({})) {
  let began = false;
  let held = "";
  return {
    began: () => began,
    onTextDelta: (delta: string) => {
      const next = readyProse(held + delta);
      held = next.held;
      if ((began ? next.ready : next.ready.trim()) === "") return;
      if (!began) emit("block.began", { block_id: blockId, kind: "rich_text", ...heading() });
      began = true;
      emit("block.delta", { block_id: blockId, delta: { segment: { type: "text", text: next.ready } } });
    },
    onTextReset: () => {
      held = "";
      if (began) emit("block.delta", { block_id: blockId, delta: { reset: true } });
    },
  };
}

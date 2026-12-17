// An agent's page, with `window.align` set up before any of its own code runs.
import type { Box, JsonValue } from "../../../shared/model";

export type PageContext = {
  image: string;
  box: Box;
  imageWidth: number;
  imageHeight: number;
  values: JsonValue;
};

function bridgeScript(context: PageContext) {
  // "<" is escaped so nothing in the data can end the script tag.
  const contextJson = JSON.stringify(context).replaceAll("<", "\\u003c");
  return `<script>
window.align = Object.assign(${contextJson}, {
  save(values) {
    window.align.values = values;
    parent.postMessage({ type: "align:save", values }, "*");
  },
});
new ResizeObserver(() => {
  const height = document.documentElement.getBoundingClientRect().height;
  parent.postMessage({ type: "align:height", height }, "*");
}).observe(document.documentElement);
</script>`;
}

export function buildPageDocument(html: string, context: PageContext) {
  const bridge = bridgeScript(context);
  const openingTags = [/<head(\s[^>]*)?>/i, /<html(\s[^>]*)?>/i, /<!doctype[^>]*>/i];
  for (const openingTag of openingTags) {
    if (openingTag.test(html)) {
      return html.replace(openingTag, (tag) => `${tag}${bridge}`);
    }
  }
  return `<!doctype html><meta charset="utf-8">${bridge}${html}`;
}

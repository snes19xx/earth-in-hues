// Renders content/methods.md (markdown-it + KaTeX) into methods.html at <!-- methods -->, at build and in dev.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import katex from "katex";
import MarkdownIt from "markdown-it";

const tex = (source, displayMode) => katex.renderToString(source, { displayMode, throwOnError: true, output: "html" });

// $...$ inline; a closing $ must not follow a space, so prices and stray dollars stay text
function inlineMath(state, silent) {
  const start = state.pos;
  if (state.src[start] !== "$" || state.src[start + 1] === "$" || state.src[start + 1] === " ") return false;
  const end = state.src.indexOf("$", start + 1);
  if (end < 0 || state.src[end - 1] === " " || state.src[end - 1] === "\\") return false;
  if (!silent) state.push("math_inline", "math", 0).content = state.src.slice(start + 1, end);
  state.pos = end + 1;
  return true;
}

// $$ on its own line opens and closes a display block
function blockMath(state, startLine, endLine, silent) {
  const lineText = (n) => state.src.slice(state.bMarks[n] + state.tShift[n], state.eMarks[n]).trim();
  if (lineText(startLine) !== "$$") return false;
  let next = startLine + 1;
  while (next < endLine && lineText(next) !== "$$") next++;
  if (next >= endLine) return false;
  if (silent) return true;
  const token = state.push("math_block", "math", 0);
  token.content = state.getLines(startLine + 1, next, state.tShift[startLine], false);
  token.map = [startLine, next + 1];
  state.line = next + 1;
  return true;
}

const md = new MarkdownIt({ html: true, typographer: true });
md.inline.ruler.after("escape", "math_inline", inlineMath);
md.block.ruler.before("fence", "math_block", blockMath, { alt: ["paragraph", "reference", "blockquote", "list"] });
md.renderer.rules.math_inline = (tokens, i) => tex(tokens[i].content, false);
md.renderer.rules.math_block = (tokens, i) => `<div class="math">${tex(tokens[i].content, true)}</div>\n`;

export const renderMarkdown = (source) => md.render(source);

/** Vite plugin: fills the methods page's placeholder from the markdown file, and reloads on edit. */
export function methodsMarkdown({ file = "content/methods.md", marker = "<!-- methods -->" } = {}) {
  let path;
  return {
    name: "methods-markdown",
    configResolved(config) { path = join(config.root, file); },
    configureServer(server) {
      server.watcher.add(path);
      server.watcher.on("change", (changed) => changed === path && server.ws.send({ type: "full-reload" }));
    },
    // KaTeX falls back to system serifs; the site uses only its own fonts
    transform(code, id) {
      if (id.includes("katex") && id.split("?")[0].endsWith(".css")) return code.replace(/,math,Times New Roman,serif/g, "");
    },
    transformIndexHtml(html) {
      return html.includes(marker) ? html.replace(marker, renderMarkdown(readFileSync(path, "utf8"))) : html;
    },
  };
}

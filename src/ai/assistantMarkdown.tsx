import type { ReactNode } from "react";

type Inline =
  | { type: "text"; text: string }
  | { type: "bold"; children: Inline[] }
  | { type: "italic"; children: Inline[] }
  | { type: "code"; text: string }
  | { type: "link"; href: string; label: string };

type Block =
  | { type: "p"; children: Inline[] }
  | { type: "h2"; children: Inline[] }
  | { type: "h3"; children: Inline[] }
  | { type: "ul"; items: Inline[][] }
  | { type: "ol"; items: Inline[][] }
  | { type: "hr" }
  | { type: "table"; headers: Inline[][]; rows: Inline[][][] };

const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);
const HREF_BASE = "https://stayblz-app.com";

function safeHref(raw: string) {
  const href = raw.trim();
  if (!href || href.startsWith("//") || href.includes("\\") || href.includes(" ")) return null;
  const relative = href.startsWith("/") && !href.startsWith("//");
  const absolute = href.startsWith("http://") || href.startsWith("https://");
  if (!relative && !absolute) return null;
  try {
    const url = new URL(href, HREF_BASE);
    if (!ALLOWED_PROTOCOLS.has(url.protocol)) return null;
    if (relative && url.origin !== HREF_BASE) return null;
    return href;
  } catch {
    return null;
  }
}

function pushText(out: Inline[], text: string) {
  if (!text) return;
  const last = out[out.length - 1];
  if (last?.type === "text") last.text += text;
  else out.push({ type: "text", text });
}

/** Inline Markdown: **bold**, *italic*, `code`, [label](href), and bare http(s) links. */
export function parseAssistantInline(text: string, depth = 0): Inline[] {
  const out: Inline[] = [];
  let i = 0;
  while (i < text.length) {
    if (text[i] === "`") {
      const end = text.indexOf("`", i + 1);
      if (end > i + 1) {
        out.push({ type: "code", text: text.slice(i + 1, end) });
        i = end + 1;
        continue;
      }
    }
    if (text.startsWith("**", i) && depth < 4) {
      const end = text.indexOf("**", i + 2);
      if (end > i + 2) {
        out.push({ type: "bold", children: parseAssistantInline(text.slice(i + 2, end), depth + 1) });
        i = end + 2;
        continue;
      }
    }
    if (text[i] === "*" && text[i + 1] !== "*" && depth < 4) {
      const end = text.indexOf("*", i + 1);
      if (end > i + 1 && text[end + 1] !== "*") {
        out.push({ type: "italic", children: parseAssistantInline(text.slice(i + 1, end), depth + 1) });
        i = end + 1;
        continue;
      }
    }
    if (text[i] === "[") {
      const close = text.indexOf("](", i + 1);
      const end = close >= 0 ? text.indexOf(")", close + 2) : -1;
      if (close > i + 1 && end > close + 2) {
        const href = safeHref(text.slice(close + 2, end));
        const label = text.slice(i + 1, close);
        if (href && label) {
          out.push({ type: "link", href, label });
          i = end + 1;
          continue;
        }
      }
    }
    const url = /https?:\/\/[^\s<]+/.exec(text.slice(i));
    if (url && url.index === 0) {
      const href = safeHref(url[0].replace(/[.,;:!?)]+$/, ""));
      if (href) {
        out.push({ type: "link", href, label: href });
        i += href.length;
        continue;
      }
    }
    pushText(out, text[i] ?? "");
    i += 1;
  }
  return out;
}

const BULLET = /^[ \t]{0,3}[-*•][ \t]+(\S.*)$/;
const NUMBER = /^[ \t]{0,3}\d{1,3}[.)][ \t]+(\S.*)$/;
const HEADING = /^[ \t]{0,3}(#{1,3})[ \t]+(\S.*?)[ \t]*#*[ \t]*$/;
const TABLE_SEP = /^:?-{3,}:?$/;
const HR_LINE = /^[ \t]{0,3}(?:-{3,}|\*{3,}|_{3,})[ \t]*$/;
const FENCE_LANG = "[A-Za-z0-9_+-]*";
const OPEN_FENCE = new RegExp(`^\\s*\`\`\`${FENCE_LANG}[ \\t]*\\n?`);
const CLOSE_FENCE = /\n?[ \t]*```[ \t]*\s*$/;
const STANDALONE_FENCE_LINE = new RegExp(`^[ \\t]*\`\`\`${FENCE_LANG}[ \\t]*$`);
const FENCE_ONLY = /^\s*`{1,3}[A-Za-z0-9_+-]*\s*$/;
const TRAILING_PARTIAL_FENCE = /\n[ \t]*`{1,3}[ \t]*$/;

/** Drop wrapping ``` / ```json fences so stream chunks never paint raw fence tokens. */
export function stripAssistantReplyFences(raw: string): string {
  let text = raw.replace(/\r\n?/g, "\n");
  if (FENCE_ONLY.test(text)) return "";
  text = text.replace(OPEN_FENCE, "");
  if (FENCE_ONLY.test(text)) return "";
  text = text.replace(CLOSE_FENCE, "");
  text = text
    .split("\n")
    .filter((line) => !STANDALONE_FENCE_LINE.test(line))
    .join("\n");
  text = text.replace(TRAILING_PARTIAL_FENCE, "");
  return text.replace(/^\n+/, "").replace(/\n+$/, "");
}

function splitTableRow(line: string): string[] | null {
  const trimmed = line.trim();
  if (!trimmed.includes("|")) return null;
  let raw = trimmed;
  if (raw.startsWith("|")) raw = raw.slice(1);
  if (raw.endsWith("|")) raw = raw.slice(0, -1);
  const cells = raw.split("|").map((cell) => cell.trim());
  return cells.length ? cells : null;
}

function isTableSeparator(line: string): boolean {
  const cells = splitTableRow(line);
  return !!cells?.length && cells.every((cell) => TABLE_SEP.test(cell.replace(/\s+/g, "")));
}

function tableCells(line: string): Inline[][] | null {
  const cells = splitTableRow(line);
  return cells ? cells.map((cell) => parseAssistantInline(cell)) : null;
}

export function parseAssistantMarkdown(text: string): Block[] {
  const cleaned = stripAssistantReplyFences(text);
  if (!cleaned.trim()) return [];
  const lines = cleaned.split("\n");
  const blocks: Block[] = [];
  let para: string[] = [];

  const flushPara = () => {
    const joined = para.join("\n").trim();
    para = [];
    if (joined) blocks.push({ type: "p", children: parseAssistantInline(joined) });
  };

  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i] ?? "";
    const heading = HEADING.exec(line);
    const hr = heading ? null : HR_LINE.test(line);
    const bullet = heading || hr ? null : BULLET.exec(line);
    const numbered = heading || hr || bullet ? null : NUMBER.exec(line);
    const headers = !heading && !hr && !bullet && !numbered ? tableCells(line) : null;
    if (headers && isTableSeparator(lines[i + 1] ?? "")) {
      flushPara();
      const rows: Inline[][][] = [];
      i += 2;
      while (i < lines.length) {
        const row = tableCells(lines[i] ?? "");
        if (!row || isTableSeparator(lines[i] ?? "")) break;
        rows.push(row);
        i += 1;
      }
      i -= 1;
      blocks.push({ type: "table", headers, rows });
      continue;
    }
    if (heading) {
      flushPara();
      const level = heading[1].length <= 2 ? "h2" : "h3";
      blocks.push({ type: level, children: parseAssistantInline(heading[2]) });
      continue;
    }
    if (hr) {
      flushPara();
      blocks.push({ type: "hr" });
      continue;
    }
    if (bullet || numbered) {
      flushPara();
      const item = parseAssistantInline((bullet ?? numbered)![1]);
      const last = blocks[blocks.length - 1];
      const kind = bullet ? "ul" : "ol";
      if (last?.type === kind) last.items.push(item);
      else blocks.push({ type: kind, items: [item] });
      continue;
    }
    if (!line.trim()) {
      flushPara();
      continue;
    }
    para.push(line);
  }
  flushPara();
  return blocks.length ? blocks : [{ type: "p", children: parseAssistantInline(cleaned) }];
}

function renderInline(nodes: Inline[], key: string): ReactNode[] {
  return nodes.map((node, i) => {
    const k = `${key}-${i}`;
    if (node.type === "text") return node.text;
    if (node.type === "code") return <code key={k}>{node.text}</code>;
    if (node.type === "bold") return <strong key={k}>{renderInline(node.children, k)}</strong>;
    if (node.type === "italic") return <em key={k}>{renderInline(node.children, k)}</em>;
    const external = node.href.startsWith("http");
    return (
      <a key={k} href={node.href} {...(external ? { target: "_blank", rel: "noreferrer noopener" } : {})}>
        {node.label}
      </a>
    );
  });
}

const RETRY_REPLY =
  /(?:tap|please)\s+retry|couldn['’]t reach the ai|took too long|stream error|couldn['’]t finish that|couldn['’]t answer just now/i;

/** True when a finished reply is asking the member to retry the last ask. */
export function replyAsksRetry(text: string): boolean {
  return RETRY_REPLY.test(text.trim());
}

function isTableish(line: string) {
  const trimmed = line.trim();
  return trimmed.startsWith("|") || (trimmed.includes("|") && trimmed.split("|").length >= 3);
}

function hideUnreadyTables(text: string): string {
  const endsWithNewline = text.endsWith("\n");
  const lines = text.split("\n");
  if (!lines.length) return text;
  let end = lines.length;
  if (endsWithNewline && lines[end - 1] === "") end -= 1;
  if (end <= 0) return text;

  let start = end;
  while (start > 0 && isTableish(lines[start - 1] ?? "")) start -= 1;
  if (start === end) {
    const last = lines[end - 1] ?? "";
    if (/^[ \t]{0,3}#{1,6}\s*$/.test(last) || (!endsWithNewline && (last.trim().startsWith("|") || /^[ \t]{0,3}#{1,6}(?:[ \t].*)?$/.test(last)))) {
      return lines.slice(0, end - 1).join("\n");
    }
    return text;
  }

  const block = lines.slice(start, end);
  const last = block[block.length - 1] ?? "";
  const lastComplete = endsWithNewline || last.trim().endsWith("|");
  const ready = block.length >= 2 && isTableSeparator(block[1] ?? "");
  if (!ready) return lines.slice(0, start).join("\n");
  if (!lastComplete) return [...lines.slice(0, end - 1)].join("\n");
  return text;
}

function hideUnclosedInlineMarkdown(text: string): string {
  let i = 0;
  while (i < text.length) {
    if (text[i] === "`") {
      const end = text.indexOf("`", i + 1);
      if (end < 0) return text.slice(0, i);
      i = end + 1;
      continue;
    }
    if (text.startsWith("**", i)) {
      const end = text.indexOf("**", i + 2);
      if (end < 0) return text.slice(0, i);
      i = end + 2;
      continue;
    }
    if (text[i] === "*" && text[i + 1] !== "*") {
      const lineStart = text.lastIndexOf("\n", i - 1) + 1;
      const before = text.slice(lineStart, i);
      if (/^[ \t]{0,3}$/.test(before) && /\s/.test(text[i + 1] ?? "")) {
        i += 1;
        continue;
      }
      const end = text.indexOf("*", i + 1);
      if (end < 0 || text[end + 1] === "*") return text.slice(0, i);
      i = end + 1;
      continue;
    }
    if (text[i] === "[") {
      const close = text.indexOf("](", i + 1);
      const end = close >= 0 ? text.indexOf(")", close + 2) : -1;
      if (close < 0 || end < 0) return text.slice(0, i);
      i = end + 1;
      continue;
    }
    i += 1;
  }
  return text;
}

/** Drop incomplete Markdown tokens and table rows while a reply is still streaming. */
export function bufferStreamingMarkdown(raw: string): string {
  const ended = /\n\s*$/.test(raw.replace(/\r\n?/g, "\n"));
  let text = stripAssistantReplyFences(raw);
  if (!text) return "";
  if (ended) text = `${text}\n`;
  const lines = text.split("\n");
  const last = lines[lines.length - 1] ?? "";
  if (!text.endsWith("\n") && /^[ \t]{0,3}#{1,6}(?:[ \t].*)?$/.test(last)) {
    lines.pop();
    text = lines.join("\n");
  } else if (!text.endsWith("\n") && /^[ \t]{0,3}#{1,6}$/.test(last.trim())) {
    lines.pop();
    text = lines.join("\n");
  }
  text = hideUnreadyTables(text);
  return hideUnclosedInlineMarkdown(text).replace(/\n+$/, "");
}

export default function AssistantMarkdown({ text, streaming = false }: { text: string; streaming?: boolean }) {
  const visible = streaming ? bufferStreamingMarkdown(text) : text;
  const blocks = parseAssistantMarkdown(visible);
  if (!blocks.length) return null;
  return (
    <div className="ai-orb-md">
      {blocks.map((block, i) => {
        if (block.type === "ul") {
          return (
            <ul key={i}>
              {block.items.map((item, j) => (
                <li key={j}>{renderInline(item, `${i}-${j}`)}</li>
              ))}
            </ul>
          );
        }
        if (block.type === "ol") {
          return (
            <ol key={i}>
              {block.items.map((item, j) => (
                <li key={j}>{renderInline(item, `${i}-${j}`)}</li>
              ))}
            </ol>
          );
        }
        if (block.type === "h2") return <h2 key={i}>{renderInline(block.children, String(i))}</h2>;
        if (block.type === "h3") return <h3 key={i}>{renderInline(block.children, String(i))}</h3>;
        if (block.type === "hr") return <hr key={i} className="ai-orb-md-hr" />;
        if (block.type === "table") {
          return (
            <div
              key={i}
              className={`ai-orb-md-table${block.headers.length > 6 ? " is-wide" : ""}`}
              role="region"
              aria-label={block.headers.length > 6 ? "Scrollable table" : "Table"}
              tabIndex={0}
            >
              <table>
                <thead>
                  <tr>
                    {block.headers.map((cell, j) => (
                      <th key={j}>{renderInline(cell, `${i}-h-${j}`)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {block.rows.map((row, r) => (
                    <tr key={r}>
                      {block.headers.map((_, c) => (
                        <td key={c}>{renderInline(row[c] ?? [], `${i}-${r}-${c}`)}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          );
        }
        return <p key={i}>{renderInline(block.children, String(i))}</p>;
      })}
    </div>
  );
}

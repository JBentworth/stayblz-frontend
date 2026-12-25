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
  | { type: "ol"; items: Inline[][] };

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

export function parseAssistantMarkdown(text: string): Block[] {
  const lines = text.replace(/\r\n?/g, "\n").split("\n");
  const blocks: Block[] = [];
  let para: string[] = [];

  const flushPara = () => {
    const joined = para.join("\n").trim();
    para = [];
    if (joined) blocks.push({ type: "p", children: parseAssistantInline(joined) });
  };

  for (const line of lines) {
    const heading = HEADING.exec(line);
    const bullet = heading ? null : BULLET.exec(line);
    const numbered = heading || bullet ? null : NUMBER.exec(line);
    if (heading) {
      flushPara();
      const level = heading[1].length <= 2 ? "h2" : "h3";
      blocks.push({ type: level, children: parseAssistantInline(heading[2]) });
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
  return blocks.length ? blocks : [{ type: "p", children: parseAssistantInline(text) }];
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

export default function AssistantMarkdown({ text }: { text: string }) {
  const blocks = parseAssistantMarkdown(text);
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
        return <p key={i}>{renderInline(block.children, String(i))}</p>;
      })}
    </div>
  );
}

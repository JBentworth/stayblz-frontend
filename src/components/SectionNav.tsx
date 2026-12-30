import { useEffect, useRef, useState } from "react";
import { NavLink } from "react-router-dom";
import "./section-nav.css";

export interface SectionLink {
  to: string;
  label: string;
  highlight?: string;
}

export default function SectionNav({
  label,
  links,
  linkState,
}: {
  label: string;
  links: SectionLink[];
  linkState?: Record<string, string>;
}) {
  const bar = useRef<HTMLElement>(null);
  const [more, setMore] = useState(false);
  const [start, setStart] = useState(false);
  useEffect(() => {
    const el = bar.current;
    if (!el) return;
    let alive = true;
    const measure = () => {
      if (!alive) return;
      const overflow = el.scrollWidth > el.clientWidth + 1;
      const atEnd = el.scrollLeft + el.clientWidth >= el.scrollWidth - 2;
      setMore(overflow && !atEnd);
      setStart(overflow && el.scrollLeft > 2);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    el.addEventListener("scroll", measure, { passive: true });
    void document.fonts?.ready.then(measure);
    return () => {
      alive = false;
      observer.disconnect();
      el.removeEventListener("scroll", measure);
    };
  }, [links]);
  return (
    <nav ref={bar} className={`section-nav gx-scroll-fade${more ? " has-more" : ""}${start ? " has-start" : ""}`} aria-label={label}>
      {links.map((link) => (
        <NavLink key={link.to} to={link.to} end state={linkState} data-ai-highlight={link.highlight}>
          {link.label}
        </NavLink>
      ))}
    </nav>
  );
}

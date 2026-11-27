import type { MouseEvent } from "react";
import type { PageMeta } from "../types";

export const POLICY_LINKS = {
  "/about": "서비스 소개",
  "/sources": "데이터 출처와 갱신 기준",
  "/privacy": "개인정보처리방침",
  "/terms": "이용조건 및 제휴 안내",
} as const;

export type PolicyPath = keyof typeof POLICY_LINKS;
export type FollowLink = (event: MouseEvent<HTMLAnchorElement>) => boolean;

export function isPolicyPath(path: string): path is PolicyPath {
  return Object.hasOwn(POLICY_LINKS, path);
}

export function cityHref(id: string) {
  return `/city/${encodeURIComponent(id)}`;
}

export function cityAt(path: string) {
  return /^\/city\/([a-z0-9-]+)$/.exec(path)?.[1];
}

export function followLocalLink(event: MouseEvent<HTMLAnchorElement>, navigate: (path: string) => void) {
  if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey ||
      event.shiftKey || event.altKey || event.currentTarget.target || event.currentTarget.hasAttribute("download")) {
    return false;
  }
  const url = new URL(event.currentTarget.href);
  if (url.origin !== window.location.origin || url.search || url.hash ||
      !(url.pathname === "/" || cityAt(url.pathname) || isPolicyPath(url.pathname))) return false;
  event.preventDefault();
  navigate(url.pathname);
  return true;
}

// Same metadata contract for the server document and client-side history entries.
export function applyPageMeta(meta: PageMeta) {
  document.title = meta.title;
  function update<T extends HTMLElement>(selector: string, create: () => T, apply: (element: T) => void) {
    const element = document.head.querySelector<T>(selector) ?? create();
    apply(element);
    if (!element.isConnected) document.head.append(element);
  }
  const setMeta = (attr: "name" | "property", key: string, content: string) =>
    update(`meta[${attr}="${key}"]`, () => document.createElement("meta"), (el) => {
      el.setAttribute(attr, key);
      el.content = content;
    });
  setMeta("name", "description", meta.description);
  setMeta("name", "twitter:card", "summary");
  setMeta("property", "og:title", meta.title);
  setMeta("property", "og:description", meta.description);
  setMeta("property", "og:url", meta.canonical);
  setMeta("property", "og:type", meta.og_type);
  update('link[rel="canonical"]', () => document.createElement("link"), (el) => {
    el.rel = "canonical";
    el.href = meta.canonical;
  });
  update("#trip-schema", () => document.createElement("script"), (el) => {
    el.id = "trip-schema";
    el.type = "application/ld+json";
    el.textContent = JSON.stringify(meta.schema);
  });
}

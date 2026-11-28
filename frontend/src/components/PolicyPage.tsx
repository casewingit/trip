import { useEffect, useState } from "react";
import type { PolicyContent } from "../types";
import { applyPageMeta, POLICY_LINKS, type FollowLink, type PolicyPath } from "../utils/routes";

export function PolicyPage({ path, onNavigate }: { path: PolicyPath; onNavigate: FollowLink }) {
  const [page, setPage] = useState<PolicyContent>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    async function readPolicy() {
      try {
        const response = await fetch(`/api/policies${path}`, { signal: controller.signal });
        if (!response.ok) throw new Error("정책 페이지 조회 실패");
        const content: PolicyContent = await response.json();
        if (controller.signal.aborted || content.page_meta.path !== path) return;
        applyPageMeta(content.page_meta);
        setPage(content);
      } catch {
        if (!controller.signal.aborted) setFailed(true);
      }
    }
    void readPolicy();
    return () => controller.abort();
  }, [path]);

  return (
    <main className="document-shell document-copy">
      <a href="/" onClick={onNavigate}>도시 브리핑으로 돌아가기</a>
      <h1 tabIndex={-1}>{POLICY_LINKS[path]}</h1>
      {!page && !failed && <p role="status">안내를 불러오는 중입니다.</p>}
      {failed && <p role="alert">안내를 불러오지 못했습니다. <a href={path}>페이지 다시 열기</a></p>}
      {page?.sections.map((section) => (
        <section key={section.heading}>
          <h2>{section.heading}</h2>
          <p>{section.text}</p>
          {section.links.length > 0 && (
            <ul>{section.links.map(([label, href]) => (
              <li key={href}><a href={href} onClick={onNavigate}>{label}</a></li>
            ))}</ul>
          )}
        </section>
      ))}
    </main>
  );
}

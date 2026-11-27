import { useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, GripVertical, X } from "lucide-react";
import { DEFAULT_ORDER, MODULES, moveModule, PRESETS, type ModuleId, type ModuleLayout } from "../utils/layout";

export function LayoutEditorModal({ layout, onSave, onClose }: {
  layout: ModuleLayout; onSave: (next: ModuleLayout) => void; onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const gesture = useRef<{id: ModuleId; y: number} | null>(null);
  const [draft, setDraft] = useState(layout);
  const [target, setTarget] = useState<ModuleId | null>(null);
  const [announcement, setAnnouncement] = useState("");
  useEffect(() => { dialog.current?.showModal(); }, []);
  const close = () => dialog.current?.close();
  const visibleCount = draft.order.length - draft.hidden.length;
  const move = (id: ModuleId, index: number) => {
    const order = moveModule(draft.order, id, index);
    if (order === draft.order) return;
    setDraft({...draft, order});
    setAnnouncement(`${MODULES[id]} · ${index + 1}번째로 이동`);
  };
  const toggle = (id: ModuleId) => {
    const wasHidden = draft.hidden.includes(id);
    if (!wasHidden && visibleCount === 1) return;
    setDraft({...draft, hidden: wasHidden ? draft.hidden.filter(item => item !== id) : [...draft.hidden, id]});
    setAnnouncement(`${MODULES[id]} · ${wasHidden ? "표시" : "숨김"}`);
  };
  function rowAt(x: number, y: number) {
    const row = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-layout-row]");
    return row && dialog.current?.contains(row) ? draft.order.find(id => id === row.dataset.layoutRow) : undefined;
  }
  return <dialog ref={dialog} className="tb-layout-editor" aria-labelledby="tb-layout-caption" onClose={onClose}
    onClick={event => { if (event.target === event.currentTarget) close(); }}>
    <div className="tb-editor-shell">
      <header className="tb-editor-head">
        <div className="tb-inline-between"><h2 id="tb-layout-caption" className="tb-sub">화면 구성</h2><button type="button" className="tb-icon" aria-label="저장하지 않고 닫기" onClick={close} autoFocus><X size={20} aria-hidden="true" /></button></div>
        <p className="tb-label">자주 쓰는 도구를 위로 옮기세요. 이 브라우저에만 저장합니다.</p>
        <div className="tb-editor-presets" aria-label="배치 프리셋" role="group">{PRESETS.map(preset =>
          <button key={preset.name} type="button" className="tb-chip" aria-pressed={!draft.hidden.length && preset.order.every((id, i) => id === draft.order[i])}
            onClick={() => {setDraft({order: preset.order, hidden: []});setAnnouncement(`${preset.name} 배치 적용`);}}>{preset.name}</button>)}</div>
      </header>
      <div className="tb-editor-body">
        <p className="tb-label tb-editor-hint">손잡이를 끌거나 ↑/↓로 이동 · {visibleCount}개 표시 (최소 1개)</p>
        <ol className="tb-editor-list">{draft.order.map((id, index) => {
          const shown = !draft.hidden.includes(id);
          return <li key={id} data-layout-row={id} data-drop-target={target === id || undefined}>
            <span className="tb-grip" aria-hidden="true"
              onPointerDown={event => {
                if (!event.isPrimary || event.button !== 0) return;
                event.currentTarget.setPointerCapture(event.pointerId);
                gesture.current = {id, y: event.clientY};
              }}
              onPointerMove={event => {
                if (gesture.current?.id !== id || Math.abs(event.clientY - gesture.current.y) < 5) return;
                const over = rowAt(event.clientX, event.clientY);
                setTarget(over && over !== id ? over : null);
              }}
              onPointerUp={event => {
                const over = rowAt(event.clientX, event.clientY);
                if (gesture.current?.id === id && over && Math.abs(event.clientY - gesture.current.y) >= 5) move(id, draft.order.indexOf(over));
                gesture.current = null;setTarget(null);
              }}
              onLostPointerCapture={() => {gesture.current = null;setTarget(null);}}><GripVertical size={17} /></span>
            <span className="tb-editor-name">{MODULES[id]}</span>
            <button type="button" className="tb-editor-arrow" aria-label={`${MODULES[id]} 위로`} aria-disabled={index === 0} onClick={() => move(id, index - 1)}><ArrowUp size={16} aria-hidden="true" /></button>
            <button type="button" className="tb-editor-arrow" aria-label={`${MODULES[id]} 아래로`} aria-disabled={index === draft.order.length - 1} onClick={() => move(id, index + 1)}><ArrowDown size={16} aria-hidden="true" /></button>
            <button type="button" className="tb-switch" role="switch" aria-label={`${MODULES[id]} 표시`} aria-checked={shown} aria-disabled={shown && visibleCount === 1} onClick={() => toggle(id)}><span aria-hidden="true" /></button>
          </li>;
        })}</ol>
        <p className="sr-only" role="status">{announcement}</p>
      </div>
      <footer className="tb-editor-actions"><button type="button" className="tb-link" onClick={() => {setDraft({order: DEFAULT_ORDER, hidden: []});setAnnouncement("기본값으로 복원했습니다.");}}>기본값 복원</button>
        <button type="button" className="tb-action" onClick={() => {onSave(draft);close();}}>완료</button></footer>
    </div>
  </dialog>;
}

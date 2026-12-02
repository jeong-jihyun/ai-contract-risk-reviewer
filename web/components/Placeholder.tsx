import { ReviewIcon } from "./Icons";

export default function Placeholder({ eyebrow, title, desc, stage }: { eyebrow: string; title: string; desc: string; stage: string }) {
  return (
    <>
      <div className="eyebrow">{eyebrow}</div>
      <h1>{title}</h1>
      <div className="card placeholder">
        <span className="doc-icon"><ReviewIcon size={24} /></span>
        <p className="muted">{desc}</p>
        <span className="stage-tag">{stage}에서 만들어요</span>
      </div>
    </>
  );
}

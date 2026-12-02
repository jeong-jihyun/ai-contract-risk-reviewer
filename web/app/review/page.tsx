import Link from "next/link";
import Placeholder from "@/components/Placeholder";
export default function Page() {
  return (
    <>
      <Placeholder eyebrow="New review" title="계약서 검토 시작" desc="제목과 계약서 내용을 넣고 동의하면 주의 문구를 찾아 드려요." stage="3단계" />
      <Link href="/review/engine-check" className="btn-primary" style={{ marginTop: 8 }}>2단계: 규칙 엔진 점검해 보기</Link>
    </>
  );
}

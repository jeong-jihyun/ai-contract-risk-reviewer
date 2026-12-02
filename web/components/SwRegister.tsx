"use client";
import { useEffect } from "react";

/** 오프라인 사용을 위한 서비스 워커 등록 (배포 환경에서만) */
export default function SwRegister() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js").catch(() => { /* 지원 안 하면 그냥 온라인으로 사용 */ });
  }, []);
  return null;
}

import { Suspense } from "react";
import KnowledgeBaseChat from "./KnowledgeBaseChat";

export default function KnowledgeBaseChatPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-slate-50">
          <div className="rounded-2xl border border-slate-200 bg-white px-6 py-5 shadow-sm">
            <p className="text-sm text-slate-600">Loading chat...</p>
          </div>
        </div>
      }
    >
      <KnowledgeBaseChat />
    </Suspense>
  );
}

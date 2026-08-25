"use client";

import Link from "next/link";
import { useEffect, useState } from "react";

interface Document {
  id: string;
  name: string;
  originalName: string;
  mimeType: string;
  size: number;
  status: "processing" | "ready" | "failed";
  chunkCount: number;
  error?: string;
  createdAt: string;
  updatedAt: string;
}

interface DocumentLibraryProps {
  refreshTrigger?: number;
}

export function DocumentLibrary({ refreshTrigger = 0 }: DocumentLibraryProps) {
  const [documents, setDocuments] = useState<Document[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchDocuments = async () => {
    try {
      setLoading(true);
      setError(null);

      const response = await fetch("/api/documents", {
        cache: "no-store",
      });
      const data = await response.json();

      if (data.success) {
        setDocuments(data.documents);
      } else {
        setError(data.message || "Failed to fetch documents");
      }
    } catch (err) {
      setError("An error occurred while fetching documents");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, [refreshTrigger]);

  const getStatusBadge = (status: Document["status"]) => {
    switch (status) {
      case "ready":
        return (
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
            Ready
          </span>
        );
      case "processing":
        return (
          <span className="rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
            Processing
          </span>
        );
      case "failed":
        return (
          <span className="rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
            Failed
          </span>
        );
      default:
        return (
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-semibold text-slate-700">
            {status}
          </span>
        );
    }
  };

  if (loading) {
    return <div className="text-slate-500 text-center py-8">Loading documents...</div>;
  }

  if (error) {
    return <div className="text-red-600 text-center py-8">{error}</div>;
  }

  if (documents.length === 0) {
    return (
      <div className="text-slate-500 text-center py-8">
        No documents yet. Upload your first document above.
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left border-collapse">
        <thead>
          <tr className="border-b border-slate-200 text-sm text-slate-500">
            <th className="py-3 px-4 font-medium">Name</th>
            <th className="py-3 px-4 font-medium">Status</th>
            <th className="py-3 px-4 font-medium text-center">Chunks</th>
            <th className="py-3 px-4 font-medium text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {documents.map((doc) => (
            <tr key={doc.id} className="border-b border-slate-100 hover:bg-slate-50">
              <td className="py-3 px-4 font-medium text-slate-900">{doc.originalName}</td>
              <td className="py-3 px-4">
                {getStatusBadge(doc.status)}
              </td>
              <td className="py-3 px-4 text-sm text-slate-600 text-center">{doc.chunkCount}</td>
              <td className="py-3 px-4 text-right">
                {doc.status === "ready" ? (
                  <Link
                    href={`/chat/${doc.id}`}
                    className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white transition hover:bg-slate-700"
                  >
                    Chat
                  </Link>
                ) : (
                  <span className="text-slate-400 text-sm">Unavailable</span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

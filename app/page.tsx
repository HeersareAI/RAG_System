"use client";

import Link from "next/link";
import { ChangeEvent, DragEvent, useEffect, useRef, useState } from "react";

type DocumentItem = {
  id: string;
  name: string;
  originalName: string;
  mimeType: string;
  size: number;
  status: "processing" | "ready" | "failed";
  chunkCount: number;
  fileUrl?: string;
  fileKey?: string;
  createdAt: string;
  updatedAt?: string;
};

export default function HomePage() {
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [documents, setDocuments] = useState<DocumentItem[]>([]);
  const [uploading, setUploading] = useState(false);
  const [dragging, setDragging] = useState(false);
  const [error, setError] = useState("");
  const [successMessage, setSuccessMessage] = useState("");
  const [deletingId, setDeletingId] =
    useState<string | null>(null);
  const [reprocessingId, setReprocessingId] =
    useState<string | null>(null);
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    new Set()
  );
  const [isBulkDeleting, setIsBulkDeleting] = useState(false);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "ready" | "processing" | "failed"
  >("all");

  const [typeFilter, setTypeFilter] = useState<
    "all" | "pdf" | "docx" | "txt" | "md"
  >("all");

  const [sortBy, setSortBy] = useState<
    "newest" | "oldest" | "name"
  >("newest");

  async function loadDocuments() {
    try {
      const response = await fetch("/api/documents", {
        cache: "no-store",
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.message || "Failed to load documents");
      }

      setDocuments(data.documents);
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to load documents"
      );
    }
  }

  useEffect(() => {
    loadDocuments();
  }, []);

  async function uploadFile(file: File) {
    setUploading(true);
    setError("");
    setSuccessMessage("");

    try {
      const formData = new FormData();
      formData.append("file", file);

      const response = await fetch("/api/documents/upload", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ||
            data.message ||
            "An error occurred during upload."
        );
      }

      setSuccessMessage(`${file.name} uploaded successfully.`);
      await loadDocuments();
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "An error occurred during upload."
      );
    } finally {
      setUploading(false);
    }
  }

  function handleFileSelect(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];

    if (file) {
      uploadFile(file);
    }

    event.target.value = "";
  }

  function handleDrop(event: DragEvent<HTMLDivElement>) {
    event.preventDefault();
    setDragging(false);

    const file = event.dataTransfer.files?.[0];

    if (file) {
      uploadFile(file);
    }
  }

  async function deleteDocument(
    documentId: string,
    documentName: string
  ) {
    const confirmed = window.confirm(
      `Delete "${documentName}"?\n\nThis will permanently remove the document, its stored original file, and its vectors from the knowledge base.`
    );

    if (!confirmed) {
      return;
    }

    try {
      setDeletingId(documentId);
      setError("");
      setSuccessMessage("");

      const response = await fetch(
        `/api/documents/${documentId}`,
        {
          method: "DELETE",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ||
            data.message ||
            "Failed to delete document"
        );
      }

      setDocuments((current) =>
        current.filter(
          (document) => document.id !== documentId
        )
      );

      setSuccessMessage(
        `${documentName} deleted successfully.`
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to delete document"
      );
    } finally {
      setDeletingId(null);
    }
  }

  async function reprocessDocument(
    documentId: string,
    documentName: string
  ) {
    const confirmed = window.confirm(
      `Reprocess "${documentName}"?\n\nThis will fetch the stored original file, delete the existing vectors, and rebuild them from scratch.`
    );

    if (!confirmed) {
      return;
    }

    try {
      setReprocessingId(documentId);
      setError("");
      setSuccessMessage("");

      const response = await fetch(
        `/api/documents/${documentId}/reprocess`,
        {
          method: "POST",
        }
      );

      const data = await response.json();

      if (!response.ok) {
        throw new Error(
          data.error ||
            data.message ||
            "Failed to reprocess document"
        );
      }

      setDocuments((current) =>
        current.map((document) =>
          document.id === documentId
            ? { ...document, status: "ready", chunkCount: data.processing?.chunks ?? document.chunkCount }
            : document
        )
      );

      setSuccessMessage(
        `${documentName} reprocessed successfully.`
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to reprocess document"
      );
      await loadDocuments();
    } finally {
      setReprocessingId(null);
    }
  }

  const filteredDocuments = [...documents]
    .filter((document) => {
      const query = searchQuery.trim().toLowerCase();

      if (!query) {
        return true;
      }

      return document.name.toLowerCase().includes(query);
    })
    .filter((document) => {
      if (statusFilter === "all") {
        return true;
      }

      return document.status === statusFilter;
    })
    .filter((document) => {
      if (typeFilter === "all") {
        return true;
      }

      const name = document.name.toLowerCase();

      return name.endsWith(`.${typeFilter}`);
    })
    .sort((a, b) => {
      if (sortBy === "name") {
        return a.name.localeCompare(b.name);
      }

      const aTime = new Date(a.createdAt).getTime();
      const bTime = new Date(b.createdAt).getTime();

      return sortBy === "oldest"
        ? aTime - bTime
        : bTime - aTime;
    });

  function formatFileSize(bytes: number) {
    if (bytes === 0) {
      return "0 B";
    }

    const units = ["B", "KB", "MB", "GB"];
    const index = Math.floor(Math.log(bytes) / Math.log(1024));

    return `${(bytes / Math.pow(1024, index)).toFixed(2)} ${units[index]}`;
  }

  function formatDate(date: string) {
    return new Date(date).toLocaleString();
  }

  const allVisibleSelected =
    filteredDocuments.length > 0 &&
    filteredDocuments.every((document) =>
      selectedIds.has(document.id)
    );

  function toggleSelection(documentId: string) {
    setSelectedIds((current) => {
      const next = new Set(current);

      if (next.has(documentId)) {
        next.delete(documentId);
      } else {
        next.add(documentId);
      }

      return next;
    });
  }

  function toggleSelectAllVisible() {
    setSelectedIds((current) => {
      const next = new Set(current);

      if (allVisibleSelected) {
        filteredDocuments.forEach((document) =>
          next.delete(document.id)
        );
      } else {
        filteredDocuments.forEach((document) =>
          next.add(document.id)
        );
      }

      return next;
    });
  }

  async function deleteSelectedDocuments() {
    if (selectedIds.size === 0) {
      return;
    }

    const selectedDocuments = documents.filter((document) =>
      selectedIds.has(document.id)
    );
    const selectedNames = selectedDocuments
      .map((document) => document.name)
      .join("\n");
    const confirmed = window.confirm(
      `Delete ${selectedIds.size} selected ${
        selectedIds.size === 1 ? "document" : "documents"
      }?\n\n${selectedNames}\n\nThis will permanently remove the selected documents, their stored original files, and their vectors from the knowledge base.`
    );

    if (!confirmed) {
      return;
    }

    try {
      setIsBulkDeleting(true);
      setError("");
      setSuccessMessage("");

      const results = await Promise.allSettled(
        Array.from(selectedIds).map((id) =>
          fetch(`/api/documents/${id}`, {
            method: "DELETE",
          })
        )
      );

      const deletedIds: string[] = [];
      const failedNames: string[] = [];

      selectedDocuments.forEach((document, index) => {
        const result = results[index];

        if (
          result.status === "fulfilled" &&
          result.value.ok
        ) {
          deletedIds.push(document.id);
        } else {
          failedNames.push(document.name);
        }
      });

      if (deletedIds.length > 0) {
        setDocuments((current) =>
          current.filter(
            (document) => !deletedIds.includes(document.id)
          )
        );
        setSelectedIds((current) => {
          const next = new Set(current);
          deletedIds.forEach((id) => next.delete(id));
          return next;
        });
      }

      if (failedNames.length > 0) {
        throw new Error(
          `Failed to delete: ${failedNames.join(", ")}`
        );
      }

      setSuccessMessage(
        `${deletedIds.length} ${
          deletedIds.length === 1 ? "document" : "documents"
        } deleted successfully.`
      );
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to delete selected documents"
      );
    } finally {
      setIsBulkDeleting(false);
    }
  }

  function getStatusBadge(status: DocumentItem["status"]) {
    if (status === "ready") {
      return (
        <span className="inline-flex rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
          Ready
        </span>
      );
    }

    if (status === "failed") {
      return (
        <span className="inline-flex rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-red-700">
          Failed
        </span>
      );
    }

    return (
      <span className="inline-flex rounded-full bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-700">
        Processing
      </span>
    );
  }

  return (
    <main className="min-h-screen bg-slate-50">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="mb-8 flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-slate-900 text-xl text-white">
              📚
            </div>

            <div>
              <h1 className="text-3xl font-bold tracking-tight text-slate-900">
                RAG Document Chat
              </h1>

              <p className="mt-1 text-sm text-slate-600 sm:text-base">
                Upload documents, build your knowledge base, and chat with them
                using AI.
              </p>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-3">
            <Link
              href="/chat"
              className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700"
            >
              <span>🧠</span>
              Chat with Knowledge Base
            </Link>

            <button
              type="button"
              onClick={loadDocuments}
              className="inline-flex h-12 w-12 items-center justify-center rounded-xl border border-slate-300 bg-white text-lg text-slate-700 transition hover:bg-slate-50"
              aria-label="Refresh document library"
              title="Refresh document library"
            >
              ↻
            </button>
          </div>
        </div>

        {/* Two-column layout */}
        <div className="grid gap-8 lg:grid-cols-2 lg:items-start">
          {/* Left: Upload */}
          <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
            <div className="mb-5">
              <h2 className="text-lg font-semibold text-slate-900">
                Upload Document
              </h2>

              <p className="mt-1 text-sm text-slate-500">
                Add a PDF, DOCX, TXT, or Markdown file to your knowledge base.
              </p>
            </div>

            <input
              ref={fileInputRef}
              type="file"
              accept=".pdf,.docx,.txt,.md"
              className="hidden"
              onChange={handleFileSelect}
            />

            <div
              onClick={() => {
                if (!uploading) {
                  fileInputRef.current?.click();
                }
              }}
              onDragOver={(event) => {
                event.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={handleDrop}
              className={[
                "cursor-pointer rounded-2xl border-2 border-dashed p-12 text-center transition lg:p-16",
                dragging
                  ? "border-blue-500 bg-blue-50"
                  : "border-slate-300 bg-slate-50 hover:border-blue-400 hover:bg-blue-50/40",
                uploading ? "pointer-events-none opacity-70" : "",
              ].join(" ")}
            >
              <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-white text-4xl shadow-sm">
                📄
              </div>

              <p className="mt-6 text-lg font-semibold text-slate-800">
                {uploading
                  ? "Uploading and processing document..."
                  : "Drop a file here or click to upload"}
              </p>

              <p className="mt-2 text-sm text-slate-500">
                PDF, DOCX, TXT, or MD up to 10 MB
              </p>
            </div>

            {successMessage && (
              <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">
                {successMessage}
              </div>
            )}

            {error && (
              <div className="mt-4 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {error}
              </div>
            )}
          </section>

          {/* Right: Library + How it works */}
          <div className="space-y-6">
            <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
              <div className="flex flex-col gap-3 border-b border-slate-200 px-6 py-5 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <h2 className="text-lg font-semibold text-slate-900">
                    Document Library
                  </h2>

                  <p className="mt-1 text-sm text-slate-500">
                    Showing {filteredDocuments.length} of {documents.length}{" "}
                    {documents.length === 1 ? "document" : "documents"} in your
                    knowledge base
                  </p>
                </div>
              </div>

              {selectedIds.size > 0 && (
                <div className="flex flex-col items-start justify-between gap-3 border-b border-slate-200 bg-blue-50/60 px-6 py-4 sm:flex-row sm:items-center">
                  <p className="text-sm font-medium text-slate-700">
                    {selectedIds.size}{" "}
                    {selectedIds.size === 1
                      ? "document"
                      : "documents"}{" "}
                    selected
                  </p>

                  <button
                    type="button"
                    onClick={deleteSelectedDocuments}
                    disabled={isBulkDeleting}
                    className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-white px-4 py-2 text-sm font-medium text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {isBulkDeleting
                      ? "Deleting..."
                      : "Delete selected"}
                  </button>
                </div>
              )}

              <div className="grid gap-3 border-b border-slate-200 bg-slate-50/50 px-6 py-4 md:grid-cols-2">
                <input
                  value={searchQuery}
                  onChange={(event) =>
                    setSearchQuery(event.target.value)
                  }
                  placeholder="Search documents..."
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 outline-none focus:border-slate-400"
                />

                <select
                  value={statusFilter}
                  onChange={(event) =>
                    setStatusFilter(
                      event.target.value as typeof statusFilter
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
                >
                  <option value="all">All statuses</option>
                  <option value="ready">Ready</option>
                  <option value="processing">Processing</option>
                  <option value="failed">Failed</option>
                </select>

                <select
                  value={typeFilter}
                  onChange={(event) =>
                    setTypeFilter(
                      event.target.value as typeof typeFilter
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
                >
                  <option value="all">All file types</option>
                  <option value="pdf">PDF</option>
                  <option value="docx">DOCX</option>
                  <option value="txt">TXT</option>
                  <option value="md">Markdown</option>
                </select>

                <select
                  value={sortBy}
                  onChange={(event) =>
                    setSortBy(
                      event.target.value as typeof sortBy
                    )
                  }
                  className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
                >
                  <option value="newest">Newest first</option>
                  <option value="oldest">Oldest first</option>
                  <option value="name">Name A-Z</option>
                </select>
              </div>

              {filteredDocuments.length === 0 ? (
                <div className="px-6 py-12 text-center">
                  <div className="text-4xl">🗂️</div>

                  <h3 className="mt-4 font-semibold text-slate-900">
                    No matching documents
                  </h3>

                  <p className="mt-2 text-sm text-slate-500">
                    Adjust your search or filters to find what you&apos;re looking
                    for.
                  </p>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="min-w-full divide-y divide-slate-200">
                    <thead className="bg-slate-50">
                      <tr>
                        <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                          <div className="flex items-center gap-2">
                            <input
                              type="checkbox"
                              checked={allVisibleSelected}
                              onChange={toggleSelectAllVisible}
                              aria-label="Select all visible documents"
                              className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                            />
                            <span>Document</span>
                          </div>
                        </th>
                        <th className="px-6 py-3 text-left text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Status
                        </th>
                        <th className="px-6 py-3 text-right text-xs font-semibold uppercase tracking-wide text-slate-500">
                          Action
                        </th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-slate-100 bg-white">
                      {filteredDocuments.map((document) => (
                        <tr
                          key={document.id}
                          className="transition hover:bg-slate-50"
                        >
                          <td className="px-6 py-4">
                            <div className="flex min-w-[200px] items-center gap-3">
                              <input
                                type="checkbox"
                                checked={selectedIds.has(document.id)}
                                onChange={() =>
                                  toggleSelection(document.id)
                                }
                                aria-label={`Select ${document.name}`}
                                className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-blue-500"
                              />

                              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-xl">
                                📄
                              </div>

                              <div className="min-w-0">
                                <p className="truncate font-medium text-slate-900">
                                  {document.name}
                                </p>

                                <p className="mt-1 truncate text-xs text-slate-500">
                                  {formatFileSize(document.size)} ·{" "}
                                  {document.chunkCount} chunk
                                  {document.chunkCount === 1 ? "" : "s"}
                                </p>
                              </div>
                            </div>
                          </td>

                          <td className="whitespace-nowrap px-6 py-4">
                            {getStatusBadge(document.status)}
                          </td>

                          <td className="whitespace-nowrap px-6 py-4 text-right">
                            <div className="flex items-center justify-end gap-2">
                              {document.status === "ready" ? (
                                <Link
                                  href={`/chat/${document.id}`}
                                  className="inline-flex items-center justify-center rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white transition hover:bg-slate-700"
                                >
                                  Chat
                                </Link>
                              ) : (
                                <button
                                  type="button"
                                  disabled
                                  className="cursor-not-allowed rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-400"
                                >
                                  Chat
                                </button>
                              )}

                              {document.fileUrl && (
                                <a
                                  href={`/api/documents/${document.id}/download`}
                                  download={document.originalName}
                                  className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition hover:bg-slate-50"
                                >
                                  Download
                                </a>
                              )}

                              <button
                                type="button"
                                onClick={() =>
                                  reprocessDocument(
                                    document.id,
                                    document.name
                                  )
                                }
                                disabled={
                                  reprocessingId === document.id ||
                                  document.status !== "ready" ||
                                  !document.fileUrl
                                }
                                title={
                                  !document.fileUrl
                                    ? "Original file is not available for reprocessing"
                                    : document.status !== "ready"
                                    ? "Wait until the document is ready"
                                    : "Rebuild vectors from the stored original file"
                                }
                                className="inline-flex items-center justify-center rounded-lg border border-blue-200 bg-white px-3 py-1.5 text-xs font-medium text-blue-600 transition hover:bg-blue-50 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {reprocessingId === document.id
                                  ? "..."
                                  : "Reprocess"}
                              </button>

                              <button
                                type="button"
                                onClick={() =>
                                  deleteDocument(
                                    document.id,
                                    document.name
                                  )
                                }
                                disabled={deletingId === document.id}
                                className="inline-flex items-center justify-center rounded-lg border border-red-200 bg-white px-3 py-1.5 text-xs font-medium text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-50"
                              >
                                {deletingId === document.id
                                  ? "..."
                                  : "Delete"}
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <h2 className="text-lg font-semibold text-slate-900">
                How it works
              </h2>

              <ol className="mt-4 space-y-3 text-sm text-slate-600">
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-700">
                    1
                  </span>
                  <span>
                    Upload a document. It is split into chunks, embedded, and
                    stored in Pinecone.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-700">
                    2
                  </span>
                  <span>
                    Ask a question in the document chat or knowledge-base chat.
                  </span>
                </li>
                <li className="flex gap-3">
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-blue-100 text-xs font-semibold text-blue-700">
                    3
                  </span>
                  <span>
                    The AI answers using only retrieved content and cites its
                    sources inline.
                  </span>
                </li>
              </ol>
            </section>
          </div>
        </div>
      </div>
    </main>
  );
}


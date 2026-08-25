"use client";

import { useState, useCallback } from "react";

interface UploadFormProps {
  onUploadSuccess: () => void;
}

const ALLOWED_TYPES = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
  "text/markdown",
];

const MAX_FILE_SIZE = 10 * 1024 * 1024;

export function UploadForm({ onUploadSuccess }: UploadFormProps) {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [message, setMessage] = useState<{
    text: string;
    type: "success" | "error";
  } | null>(null);

  const handleFile = useCallback(async (file: File) => {
    if (file.size > MAX_FILE_SIZE) {
      setMessage({ text: "File is too large. Maximum size is 10 MB.", type: "error" });
      return;
    }

    if (!ALLOWED_TYPES.includes(file.type)) {
      setMessage({ text: "Unsupported file type. Use PDF, DOCX, TXT, or MD.", type: "error" });
      return;
    }

    setIsUploading(true);
    setMessage(null);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch("/api/documents/upload", {
        method: "POST",
        body: formData,
      });

      const data = await response.json();

      if (data.success) {
        setMessage({ text: `Uploaded: ${data.document.name}`, type: "success" });
        onUploadSuccess();
      } else {
        setMessage({ text: data.message || "Upload failed", type: "error" });
      }
    } catch (error) {
      setMessage({ text: "An error occurred during upload.", type: "error" });
    } finally {
      setIsUploading(false);
    }
  }, [onUploadSuccess]);

  const onDragOver = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const onDragLeave = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);
  };

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDragging(false);

    const file = e.dataTransfer.files[0];
    if (file) {
      handleFile(file);
    }
  };

  const onFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      handleFile(file);
    }
  };

  const formatBytes = (bytes: number) => {
    if (bytes === 0) return "0 B";
    const k = 1024;
    const sizes = ["B", "KB", "MB", "GB"];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
  };

  return (
    <div className="space-y-4">
      <div
        onDragOver={onDragOver}
        onDragLeave={onDragLeave}
        onDrop={onDrop}
        className={`mt-5 rounded-xl border-2 border-dashed border-slate-300 p-12 text-center transition hover:border-blue-500 hover:bg-blue-50/40 ${
          isDragging ? "border-blue-500 bg-blue-50/40" : ""
        }`}
      >
        <input
          type="file"
          accept=".pdf,.docx,.txt,.md"
          onChange={onFileChange}
          className="hidden"
          id="file-upload"
          disabled={isUploading}
        />
        <label
          htmlFor="file-upload"
          className="cursor-pointer flex flex-col items-center"
        >
          <span className="text-4xl">📄</span>
          <p className="mt-4 font-medium text-slate-800">
            {isUploading ? "Uploading..." : "Drop a file here or click to upload"}
          </p>
          <p className="mt-2 text-sm text-slate-500">
            PDF, DOCX, TXT, or MD up to {formatBytes(MAX_FILE_SIZE)}
          </p>
        </label>
      </div>

      {message && (
        <div
          className={`p-3 rounded-lg text-sm ${
            message.type === "success"
              ? "bg-green-100 text-green-800"
              : "bg-red-100 text-red-800"
          }`}
        >
          {message.text}
        </div>
      )}
    </div>
  );
}

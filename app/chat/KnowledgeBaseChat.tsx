"use client";

import Link from "next/link";
import {
  FormEvent,
  useEffect,
  useRef,
  useState,
} from "react";
import { flushSync } from "react-dom";
import {
  EllipsisVerticalIcon,
} from "@heroicons/react/24/outline";
import {
  useRouter,
  useSearchParams,
} from "next/navigation";
import { CitationText } from "@/components/CitationText";

type Source = {
  number?: number;
  documentId: string;
  filename: string;
  chunkIndex: number | null;
  score: number;
  text: string;
};

type Message = {
  id: string;
  role: "user" | "assistant";
  content: string;
  sources?: Source[];
};

type ConversationListItem = {
  id: string;
  title: string;
  mode: "document" | "knowledge-base";
  documentId?: string | null;
  documentName?: string | null;
  createdAt: string;
  updatedAt: string;
};

type Conversation = {
  id: string;
  title: string;
  mode: "document" | "knowledge-base";
  documentId?: string;
  documentName?: string;
  messages: Message[];
  createdAt: string;
  updatedAt: string;
};

export default function KnowledgeBaseChat() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialConversationId = searchParams.get("conversation");

  const [messages, setMessages] = useState<Message[]>([]);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState("");
  const [conversationId, setConversationId] = useState<string | null>(
    initialConversationId
  );
  const [conversationTitle, setConversationTitle] = useState(
    "Knowledge Base Chat"
  );
  const [conversations, setConversations] = useState<ConversationListItem[]>([]);
  const [loadingConversations, setLoadingConversations] = useState(true);
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState("");
  const [streamingContent, setStreamingContent] = useState("");
  const [streamingSources, setStreamingSources] = useState<Source[] | null>(null);
  const streamingRef = useRef("");
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const sourceCardRefs = useRef<(HTMLDivElement | null)[]>([]);

  function scrollToSource(index: number) {
    const element = sourceCardRefs.current[index];

    if (element) {
      element.scrollIntoView({ behavior: "smooth", block: "nearest" });
      element.classList.add("ring-2", "ring-blue-300", "ring-offset-2");

      globalThis.setTimeout(() => {
        element.classList.remove("ring-2", "ring-blue-300", "ring-offset-2");
      }, 1500);
    }
  }

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({
      behavior: "smooth",
    });
  }, [messages, sending]);

  useEffect(() => {
    loadConversations();
  }, []);

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      const target = event.target as Node;
      const menuContainers = document.querySelectorAll(
        "[data-conversation-menu]"
      );
      let insideMenu = false;

      menuContainers.forEach((container) => {
        if (container.contains(target)) {
          insideMenu = true;
        }
      });

      if (!insideMenu) {
        setOpenMenuId(null);
      }
    }

    document.addEventListener("mousedown", handleClickOutside);

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, []);

  useEffect(() => {
    async function restoreConversation() {
      if (!initialConversationId) {
        return;
      }

      try {
        const conversation =
          await loadConversation(initialConversationId);

        if (conversation.mode !== "knowledge-base") {
          throw new Error(
            "This is not a knowledge base conversation."
          );
        }

        setConversationId(conversation.id);
        setConversationTitle(conversation.title);
        setMessages(
          conversation.messages.map(
            (message: Message & { id?: string }) => ({
              id: message.id || crypto.randomUUID(),
              role: message.role,
              content: message.content,
              sources: message.sources,
            })
          )
        );
      } catch (error) {
        setError(
          error instanceof Error
            ? error.message
            : "Failed to load conversation"
        );
        setConversationId(null);
        setConversationTitle("Knowledge Base Chat");
        setMessages([]);
      }
    }

    restoreConversation();
  }, [initialConversationId]);

  async function loadConversations() {
    try {
      setLoadingConversations(true);
      const response = await fetch("/api/conversations", {
        cache: "no-store",
      });
      const data = await response.json();

      if (data.success) {
        setConversations(
          data.conversations.filter(
            (conversation: ConversationListItem) =>
              conversation.mode === "knowledge-base"
          )
        );
      }
    } catch (error) {
      console.error("Failed to load conversations:", error);
    } finally {
      setLoadingConversations(false);
    }
  }

  async function loadConversation(id: string): Promise<Conversation> {
    const response = await fetch(`/api/conversations/${id}`, {
      cache: "no-store",
    });
    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || "Failed to load conversation");
    }

    return data.conversation as Conversation;
  }

  async function createConversation(title?: string) {
    const response = await fetch("/api/conversations", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        mode: "knowledge-base",
        title,
      }),
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || "Failed to create conversation");
    }

    return data.conversation.id as string;
  }

  async function saveMessage(
    id: string,
    role: "user" | "assistant",
    content: string,
    sources: Source[] = []
  ) {
    const response = await fetch(`/api/conversations/${id}/messages`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        role,
        content,
        sources,
      }),
    });

    const data = await response.json();

    if (!response.ok || !data.success) {
      throw new Error(data.message || "Failed to save message");
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault();

    const question = input.trim();

    if (!question || sending) {
      return;
    }

    const userMessage: Message = {
      id: crypto.randomUUID(),
      role: "user",
      content: question,
    };

    setMessages((current) => [...current, userMessage]);
    setInput("");
    setSending(true);
    setError("");

    try {
      let activeConversationId = conversationId;

      if (!activeConversationId) {
        const title = question.slice(0, 60) || "Knowledge Base Chat";
        activeConversationId = await createConversation(title);
        setConversationId(activeConversationId);
        setConversationTitle(title);
        await loadConversations();
        router.replace(`/chat?conversation=${activeConversationId}`);
      }

      await saveMessage(activeConversationId, "user", question);

      const streamResponse = await fetch("/api/knowledge-chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ question }),
      });

      if (!streamResponse.ok) {
        const errorData = await streamResponse.json();
        throw new Error(errorData.message || "Failed to get answer");
      }

      const contentType = streamResponse.headers.get("Content-Type") || "";

      if (contentType.includes("application/json")) {
        const jsonData = await streamResponse.json();
        const fullAnswer =
          jsonData.answer ||
          "I couldn't find relevant information in the knowledge base.";

        const assistantMessage: Message = {
          id: crypto.randomUUID(),
          role: "assistant",
          content: fullAnswer,
          sources: [],
        };

        setMessages((current) => [...current, assistantMessage]);

        await saveMessage(
          activeConversationId,
          "assistant",
          fullAnswer,
          []
        );

        setSending(false);
        return;
      }

      if (!streamResponse.body) {
        throw new Error("No response stream available");
      }

      setStreamingContent("");
      setStreamingSources([]);
      streamingRef.current = "";

      const reader = streamResponse.body.getReader();
      const decoder = new TextDecoder();
      let rawBuffer = "";
      let sources: Source[] = [];
      let sourcesParsed = false;

      while (true) {
        const { done, value } = await reader.read();

        if (done) {
          break;
        }

        const chunk = decoder.decode(value, { stream: true });
        rawBuffer += chunk;

        if (!sourcesParsed && rawBuffer.startsWith("__RAG_SOURCES__")) {
          const endMarker = "__END_RAG_SOURCES__";
          const endIndex = rawBuffer.indexOf(endMarker);

          if (endIndex !== -1) {
            const encodedSources = rawBuffer.slice(
              "__RAG_SOURCES__".length,
              endIndex
            );
            sources = JSON.parse(decodeURIComponent(encodedSources));
            setStreamingSources(sources);
            rawBuffer = rawBuffer.slice(endIndex + endMarker.length);
            sourcesParsed = true;
          } else {
            continue;
          }
        }

        streamingRef.current = rawBuffer;

        flushSync(() => {
          setStreamingContent(streamingRef.current);
        });

        await new Promise((resolve) => setTimeout(resolve, 40));
      }

      const fullAnswer = streamingRef.current;

      setStreamingContent("");
      setStreamingSources(null);

      const assistantMessage: Message = {
        id: crypto.randomUUID(),
        role: "assistant",
        content: fullAnswer,
        sources,
      };

      setMessages((current) => [...current, assistantMessage]);

      await saveMessage(
        activeConversationId,
        "assistant",
        fullAnswer,
        sources
      );
    } catch (error) {
      setError(
        error instanceof Error ? error.message : "Something went wrong"
      );
    } finally {
      setSending(false);
    }
  }

  function startNewChat() {
    setConversationId(null);
    setConversationTitle("Knowledge Base Chat");
    setMessages([]);
    setInput("");
    setError("");
    router.push("/chat");
  }

  async function renameConversation(id: string, newTitle: string) {
    try {
      const response = await fetch(`/api/conversations/${id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title: newTitle }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to rename conversation");
      }

      setConversations((current) =>
        current.map((conversation) =>
          conversation.id === id
            ? { ...conversation, title: newTitle }
            : conversation
        )
      );

      if (conversationId === id) {
        setConversationTitle(newTitle);
      }
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to rename conversation"
      );
    }
  }

  async function deleteConversation(id: string) {
    if (!window.confirm("Delete this conversation?")) {
      return;
    }

    try {
      const response = await fetch(`/api/conversations/${id}`, {
        method: "DELETE",
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to delete conversation");
      }

      setConversations((current) =>
        current.filter((conversation) => conversation.id !== id)
      );

      if (conversationId === id) {
        setConversationId(null);
        setConversationTitle("Knowledge Base Chat");
        setMessages([]);
        setInput("");
        setError("");
        router.push("/chat");
      }
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to delete conversation"
      );
    }
  }

  async function clearAllConversations() {
    if (!window.confirm("Clear all knowledge base chats?")) {
      return;
    }

    try {
      const response = await fetch(
        "/api/conversations?mode=knowledge-base",
        {
          method: "DELETE",
        }
      );

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.message || "Failed to clear chats");
      }

      setConversations([]);

      if (conversationId) {
        setConversationId(null);
        setConversationTitle("Knowledge Base Chat");
        setMessages([]);
        setInput("");
        setError("");
        router.push("/chat");
      }
    } catch (error) {
      setError(
        error instanceof Error
          ? error.message
          : "Failed to clear chats"
      );
    }
  }

  return (
    <div className="flex min-h-screen bg-slate-50">
      <aside className="hidden w-72 shrink-0 border-r border-slate-200 bg-white md:flex md:flex-col">
        <div className="border-b border-slate-200 p-4">
          <Link
            href="/"
            className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 transition hover:text-slate-900"
          >
            ← Documents
          </Link>
        </div>

        <button
          type="button"
          onClick={startNewChat}
          className="mx-4 mt-4 rounded-xl bg-slate-900 px-4 py-3 text-sm font-semibold text-white transition hover:bg-slate-700"
        >
          + New Chat
        </button>

        <div className="mt-6 flex-1 overflow-y-auto px-3">
          <div className="flex items-center justify-between px-2">
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Recent Chats
            </p>

            {!loadingConversations && conversations.length > 0 && (
              <button
                type="button"
                onClick={clearAllConversations}
                className="text-xs font-medium text-slate-400 transition hover:text-red-600"
              >
                Clear all
              </button>
            )}
          </div>

          <div className="mt-3 space-y-1">
            {loadingConversations ? (
              <p className="px-2 text-sm text-slate-500">
                Loading conversations...
              </p>
            ) : conversations.length === 0 ? (
              <p className="px-2 text-sm text-slate-500">
                No conversations yet.
              </p>
            ) : (
              conversations.map((conversation) => {
                const active =
                  conversation.id === conversationId;
                const isMenuOpen = openMenuId === conversation.id;
                const isRenaming = renamingId === conversation.id;

                return (
                  <div
                    key={conversation.id}
                    className={[
                      "group relative flex items-center justify-between rounded-lg transition",
                      active
                        ? "bg-slate-100 text-slate-900"
                        : "text-slate-600 hover:bg-slate-50 hover:text-slate-900",
                    ].join(" ")}
                  >
                    {isRenaming ? (
                      <form
                        className="flex-1 px-2 py-2"
                        onSubmit={(event) => {
                          event.preventDefault();

                          const newTitle = renameValue.trim();

                          if (newTitle) {
                            renameConversation(conversation.id, newTitle);
                          }

                          setRenamingId(null);
                          setRenameValue("");
                        }}
                      >
                        <input
                          type="text"
                          value={renameValue}
                          onChange={(event) =>
                            setRenameValue(event.target.value)
                          }
                          onBlur={() => {
                            const newTitle = renameValue.trim();

                            if (newTitle) {
                              renameConversation(conversation.id, newTitle);
                            }

                            setRenamingId(null);
                            setRenameValue("");
                          }}
                          onFocus={(event) => event.target.select()}
                          autoFocus
                          className="w-full rounded-md border border-slate-300 px-2 py-1.5 text-sm outline-none focus:border-slate-400"
                        />
                      </form>
                    ) : (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            router.push(
                              `/chat?conversation=${conversation.id}`
                            )
                          }
                          className="min-w-0 flex-1 rounded-lg px-3 py-3 text-left text-sm"
                        >
                          <p className="truncate font-medium">
                            {conversation.title}
                          </p>

                          <p className="mt-1 text-xs text-slate-400">
                            {new Date(
                              conversation.updatedAt
                            ).toLocaleDateString()}
                          </p>
                        </button>

                        <div
                          className="relative pr-2"
                          data-conversation-menu
                        >
                          <button
                            type="button"
                            onClick={(event) => {
                              event.stopPropagation();
                              setOpenMenuId(
                                isMenuOpen ? null : conversation.id
                              );
                            }}
                            className="rounded-md p-1 text-slate-400 transition hover:bg-slate-200 hover:text-slate-600"
                          >
                            <EllipsisVerticalIcon className="h-4 w-4" />
                          </button>

                          {isMenuOpen && (
                            <div className="absolute right-0 top-full z-10 mt-1 w-32 rounded-lg border border-slate-200 bg-white py-1 shadow-lg">
                              <button
                                type="button"
                                onClick={() => {
                                  setRenamingId(conversation.id);
                                  setRenameValue(conversation.title);
                                  setOpenMenuId(null);
                                }}
                                className="block w-full px-4 py-2 text-left text-sm text-slate-700 transition hover:bg-slate-50"
                              >
                                Rename
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  deleteConversation(conversation.id);
                                  setOpenMenuId(null);
                                }}
                                className="block w-full px-4 py-2 text-left text-sm text-red-600 transition hover:bg-slate-50"
                              >
                                Delete
                              </button>
                            </div>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>

        {!loadingConversations && conversations.length > 0 && (
          <div className="border-t border-slate-200 p-4">
            <button
              type="button"
              onClick={clearAllConversations}
              className="w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-red-600 transition hover:bg-red-50"
            >
              Clear all chats
            </button>
          </div>
        )}

        <div className="border-t border-slate-200 p-4">
          <Link
            href="/"
            className="block rounded-lg px-3 py-2 text-sm font-medium text-slate-600 transition hover:bg-slate-50 hover:text-slate-900"
          >
            ← Document Library
          </Link>
        </div>
      </aside>

      <main className="flex min-h-screen flex-1 flex-col bg-slate-50">
        <header className="sticky top-0 z-20 border-b border-slate-200 bg-white/95 backdrop-blur">
          <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-4 px-4 py-4 sm:px-6">
            <div className="flex min-w-0 items-center gap-4">
              <Link
                href="/"
                className="inline-flex shrink-0 items-center rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 md:hidden"
              >
                ←
              </Link>

              <div className="min-w-0">
                <h1 className="truncate text-base font-semibold text-slate-900 sm:text-lg">
                  {conversationTitle}
                </h1>

                <p className="mt-1 text-xs text-slate-500">
                  Ask questions across all uploaded documents
                </p>
              </div>
            </div>
          </div>
        </header>

        <section className="mx-auto flex w-full max-w-5xl flex-1 flex-col px-4 py-6 sm:px-6">
          <div className="flex-1 space-y-6 pb-40">
            {messages.length === 0 && (
              <div className="mx-auto mt-12 max-w-2xl text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-900 text-3xl text-white shadow-sm">
                  🧠
                </div>

                <h2 className="mt-6 text-2xl font-bold tracking-tight text-slate-900">
                  Chat with your knowledge base
                </h2>

                <p className="mt-3 text-sm leading-6 text-slate-600">
                  Ask questions across all your uploaded documents. Answers are
                  generated from the most relevant passages found anywhere in
                  your knowledge base.
                </p>

                <div className="mt-8 grid gap-3 text-left sm:grid-cols-2">
                  {[
                    "Summarize the key themes across my documents.",
                    "Compare the information in different documents.",
                    "What does each document cover?",
                    "Find specific facts mentioned in my files.",
                  ].map((prompt) => (
                    <button
                      key={prompt}
                      type="button"
                      onClick={() => setInput(prompt)}
                      className="rounded-xl border border-slate-200 bg-white p-4 text-left text-sm font-medium text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50"
                    >
                      {prompt}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((message) => (
              <div
                key={message.id}
                className={
                  message.role === "user"
                    ? "flex justify-end"
                    : "flex justify-start"
                }
              >
                <div
                  className={
                    message.role === "user"
                      ? "max-w-[85%] rounded-2xl rounded-br-md bg-slate-900 px-5 py-4 text-white sm:max-w-[75%]"
                      : "w-full max-w-3xl rounded-2xl border border-slate-200 bg-white px-5 py-5 text-slate-800 shadow-sm"
                  }
                >
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wide opacity-70">
                    {message.role === "user" ? "You" : "AI Assistant"}
                  </div>

                  <div className="whitespace-pre-wrap text-sm leading-7 sm:text-base">
                    <CitationText
                      text={message.content}
                      onCitationClick={scrollToSource}
                    />
                  </div>

                  {message.role === "assistant" &&
                    message.sources &&
                    message.sources.length > 0 && (
                      <div className="mt-5 border-t border-slate-100 pt-4">
                        <details className="group" open>
                          <summary className="cursor-pointer list-none text-sm font-semibold text-slate-700">
                            Sources ({message.sources.length})
                          </summary>

                          <div className="mt-4 grid gap-3">
                            {message.sources.map((source, index) => (
                              <div
                                key={`${source.documentId}-${source.chunkIndex}-${index}`}
                                ref={(element) => {
                                  sourceCardRefs.current[index] = element;
                                }}
                                className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 transition"
                              >
                                <div className="flex flex-col gap-2 border-b border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                                  <div className="flex min-w-0 items-center gap-2">
                                    <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-blue-100 px-1.5 text-[10px] font-bold text-blue-700">
                                      {source.number ?? index + 1}
                                    </span>
                                    <div className="min-w-0">
                                      <p className="truncate text-sm font-semibold text-slate-800">
                                        {source.filename}
                                      </p>
                                      <p className="mt-0.5 text-xs text-slate-500">
                                        Chunk {source.chunkIndex ?? "Unknown"} ·{" "}
                                        Similarity {source.score.toFixed(3)}
                                      </p>
                                    </div>
                                  </div>
                                  {source.documentId && (
                                    <Link
                                      href={`/chat/${source.documentId}`}
                                      className="shrink-0 text-xs font-medium text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline"
                                    >
                                      Open document
                                    </Link>
                                  )}
                                </div>
                                <div className="px-4 py-3">
                                  <p className="whitespace-pre-wrap text-sm leading-6 text-slate-600">
                                    {source.text}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        </details>
                      </div>
                    )}
                </div>
              </div>
            ))}

            {streamingContent && (
              <div className="flex justify-start">
                <div className="w-full max-w-3xl rounded-2xl border border-slate-200 bg-white px-5 py-5 text-slate-800 shadow-sm">
                  <div className="mb-2 text-xs font-semibold uppercase tracking-wide opacity-70">
                    AI Assistant
                  </div>

                  <div className="whitespace-pre-wrap text-sm leading-7 sm:text-base">
                    <CitationText
                      text={streamingContent}
                      onCitationClick={scrollToSource}
                    />
                  </div>

                  {streamingSources && streamingSources.length > 0 && (
                    <div className="mt-5 border-t border-slate-100 pt-4">
                      <details className="group" open>
                        <summary className="cursor-pointer list-none text-sm font-semibold text-slate-700">
                          Sources ({streamingSources.length})
                        </summary>

                        <div className="mt-4 grid gap-3">
                          {streamingSources.map((source, index) => (
                            <div
                              key={`${source.documentId}-${source.chunkIndex}-${index}`}
                              ref={(element) => {
                                sourceCardRefs.current[index] = element;
                              }}
                              className="overflow-hidden rounded-xl border border-slate-200 bg-slate-50 transition"
                            >
                              <div className="flex flex-col gap-2 border-b border-slate-200 bg-white px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                                <div className="flex min-w-0 items-center gap-2">
                                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-blue-100 px-1.5 text-[10px] font-bold text-blue-700">
                                    {source.number ?? index + 1}
                                  </span>
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-semibold text-slate-800">
                                      {source.filename}
                                    </p>
                                    <p className="mt-0.5 text-xs text-slate-500">
                                      Chunk {source.chunkIndex ?? "Unknown"} ·{" "}
                                      Similarity {source.score.toFixed(3)}
                                    </p>
                                  </div>
                                </div>
                                {source.documentId && (
                                  <Link
                                    href={`/chat/${source.documentId}`}
                                    className="shrink-0 text-xs font-medium text-slate-600 underline-offset-2 hover:text-slate-900 hover:underline"
                                  >
                                    Open document
                                  </Link>
                                )}
                              </div>
                              <div className="px-4 py-3">
                                <p className="whitespace-pre-wrap text-sm leading-6 text-slate-600">
                                  {source.text}
                                </p>
                              </div>
                            </div>
                          ))}
                        </div>
                      </details>
                    </div>
                  )}
                </div>
              </div>
            )}

            {sending && !streamingContent && (
              <div className="flex justify-start">
                <div className="rounded-2xl border border-slate-200 bg-white px-5 py-4 shadow-sm">
                  <div className="flex items-center gap-2 text-sm text-slate-600">
                    <span className="h-2 w-2 animate-pulse rounded-full bg-slate-400" />
                    <span className="h-2 w-2 animate-pulse rounded-full bg-slate-400 [animation-delay:150ms]" />
                    <span className="h-2 w-2 animate-pulse rounded-full bg-slate-400 [animation-delay:300ms]" />
                    <span className="ml-2">Searching knowledge base...</span>
                  </div>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </section>

        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-slate-200 bg-white/95 backdrop-blur md:left-72">
          <div className="mx-auto w-full max-w-5xl px-4 py-4 sm:px-6">
            {error && (
              <div className="mb-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex items-end gap-3">
              <div className="flex-1 rounded-2xl border border-slate-300 bg-white shadow-sm transition focus-within:border-slate-400 focus-within:ring-2 focus-within:ring-slate-100">
                <textarea
                  value={input}
                  onChange={(event) => setInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter" && !event.shiftKey) {
                      event.preventDefault();

                      if (input.trim() && !sending) {
                        event.currentTarget.form?.requestSubmit();
                      }
                    }
                  }}
                  placeholder="Ask a question across your knowledge base..."
                  disabled={sending}
                  rows={1}
                  className="max-h-40 min-h-[54px] w-full resize-none bg-transparent px-4 py-4 text-sm text-slate-900 outline-none placeholder:text-slate-400"
                />
              </div>

              <button
                type="submit"
                disabled={sending || !input.trim()}
                className="inline-flex h-[54px] shrink-0 items-center justify-center rounded-xl bg-slate-900 px-5 text-sm font-semibold text-white transition hover:bg-slate-700 disabled:cursor-not-allowed disabled:bg-slate-300"
              >
                {sending ? "Sending..." : "Send"}
              </button>
            </form>

            <p className="mt-2 text-center text-xs text-slate-400">
              AI answers are grounded in retrieved document content.
            </p>
          </div>
        </div>
      </main>
    </div>
  );
}

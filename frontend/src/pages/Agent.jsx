import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Bot,
  Check,
  Copy,
  Send,
  Sparkles,
  Square,
  Table as TableIcon,
  User,
  X,
} from "lucide-react";
import clsx from "clsx";
import { api } from "../lib/api";

const EXAMPLE_QUESTIONS = [
  "Top 5 champion T1 pick nhiều nhất năm 2023?",
  "Faker thắng bao nhiêu trận năm 2024?",
];

const MAX_QUESTION_LENGTH = 500;
const REQUEST_TIMEOUT_MS = 60_000;

function textValue(value) {
  if (value === null || value === undefined) return "";
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  try {
    return JSON.stringify(value);
  } catch {
    return String(value);
  }
}

function safeDetail(value) {
  if (Array.isArray(value)) {
    return value.map((item) => {
      if (item && typeof item === "object") {
        const location = Array.isArray(item.loc) ? item.loc.join(".") : "";
        const message = item.msg || item.message || "";
        return [location, message].filter(Boolean).join(": ") || textValue(item);
      }
      return textValue(item);
    }).filter(Boolean).join("; ");
  }
  return textValue(value);
}

function errorStatus(message) {
  const match = String(message ?? "").match(/\bAPI error (\d{3})\b/i);
  return match ? Number(match[1]) : null;
}

function friendlyTransportError(error) {
  const message = textValue(error?.message);
  const status = finiteHttpStatus(error?.status) ?? errorStatus(message);
  if (status === 429) return "Dịch vụ đang giới hạn yêu cầu. Vui lòng thử lại sau.";
  if (status === 503) return "Agent hiện chưa sẵn sàng. Vui lòng thử lại sau.";
  if (status !== null) return `Yêu cầu thất bại với HTTP ${status}. Vui lòng thử lại.`;
  return "Không thể kết nối dịch vụ Agent. Kiểm tra kết nối rồi thử lại.";
}

function finiteHttpStatus(value) {
  const status = Number(value);
  return Number.isInteger(status) && status >= 400 && status <= 599 ? status : null;
}

function responseErrorKind(value) {
  const error = textValue(value).toLowerCase();
  if (error.startsWith("llm error:")) return "Lỗi dịch vụ AI";
  if (error.includes("truy vấn dữ liệu thất bại")) return "Lỗi truy vấn SQL";
  return "Lỗi";
}

function CopySqlButton({ sql }) {
  const [copied, setCopied] = useState(false);
  const [copyError, setCopyError] = useState("");

  async function copySql() {
    setCopyError("");
    try {
      await navigator.clipboard.writeText(sql);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopyError("Không thể sao chép trên trình duyệt này.");
    }
  }

  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={copySql}
        aria-label="Sao chép SQL"
        className="inline-flex items-center gap-1 rounded-md border border-border px-2 py-1 text-xs text-textMuted hover:text-text"
      >
        {copied ? <Check size={13} aria-hidden="true" /> : <Copy size={13} aria-hidden="true" />}
        {copied ? "Đã sao chép" : "Sao chép SQL"}
      </button>
      {copyError && <span role="status" className="text-xs text-textMuted">{copyError}</span>}
    </div>
  );
}

function SqlBlock({ sql }) {
  const [expanded, setExpanded] = useState(false);
  if (typeof sql !== "string" || !sql.trim()) return null;

  return (
    <div className="mt-3 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button
          type="button"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
          className="text-xs font-medium text-textMuted hover:text-accent"
        >
          {expanded ? "Ẩn SQL" : "Xem SQL"}
        </button>
        {expanded && <CopySqlButton sql={sql} />}
      </div>
      {expanded && (
        <pre className="mt-2 max-h-64 overflow-auto rounded-lg border border-border bg-bg p-3 text-xs leading-relaxed text-text">
          <code>{sql}</code>
        </pre>
      )}
    </div>
  );
}

function ResultsTable({ data }) {
  if (!Array.isArray(data) || data.length === 0) return null;
  const columns = [...new Set(data.flatMap((row) =>
    row && typeof row === "object" && !Array.isArray(row) ? Object.keys(row) : []
  ))];
  if (!columns.length) return null;

  return (
    <div className="mt-3 max-h-80 overflow-auto rounded-lg border border-border">
      <table className="w-full min-w-max text-left text-xs">
        <thead className="sticky top-0 z-10 bg-surface">
          <tr>
            {columns.map((column) => (
              <th
                key={column}
                scope="col"
                className="border-b border-border px-3 py-2 font-medium uppercase tracking-wide text-textMuted"
              >
                {column}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.map((row, rowIndex) => (
            <tr key={rowIndex} className="border-b border-border/50 last:border-0">
              {columns.map((column) => (
                <td key={column} className="max-w-[260px] break-words px-3 py-2 font-mono text-text">
                  {row?.[column] === null || row?.[column] === undefined
                    ? "—"
                    : textValue(row[column])}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function IntentPanel({ message, onRetry, onEdit, onUseExample }) {
  const data = Array.isArray(message.data) ? message.data : [];
  const isSingleValue = data.length === 1
    && data[0]
    && typeof data[0] === "object"
    && Object.keys(data[0]).length === 1;
  const singleColumn = isSingleValue ? Object.keys(data[0])[0] : "";

  if (message.status === "loading") {
    return (
      <div role="status" className="flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-3 text-sm text-textMuted">
        <span className="h-2 w-2 animate-pulse rounded-full bg-accent" />
        Đang xử lý câu hỏi độc lập…
      </div>
    );
  }

  if (message.status === "stopped") {
    return (
      <div role="status" className="rounded-xl border border-border bg-surface px-4 py-3 text-sm text-textMuted">
        Yêu cầu đã được dừng.
      </div>
    );
  }

  if (message.status === "transport-error" || message.intent === "ERROR") {
    const title = message.errorKind || "Lỗi";
    return (
      <div role="alert" className="rounded-xl border border-loss/30 bg-loss/5 p-4">
        <div className="flex items-center gap-2 font-semibold text-loss">
          <AlertCircle size={16} aria-hidden="true" />
          {title}
        </div>
        <p className="mt-2 break-words text-sm text-text">
          {message.status === "transport-error"
            ? message.friendlyMessage
            : message.answer || "Agent chưa thể xử lý câu hỏi này."}
        </p>
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <button type="button" onClick={() => onRetry(message)} className="rounded-md border border-loss/40 px-3 py-1.5 text-xs font-medium text-loss hover:bg-loss/10">
            Thử lại
          </button>
          {message.technicalDetails && (
            <details className="min-w-0 text-xs text-textMuted">
              <summary className="cursor-pointer">Chi tiết kỹ thuật</summary>
              <pre className="mt-2 max-h-40 max-w-full overflow-auto whitespace-pre-wrap break-words rounded-md border border-border bg-bg p-2">
                {message.technicalDetails}
              </pre>
            </details>
          )}
        </div>
        {message.sql && <SqlBlock sql={message.sql} />}
      </div>
    );
  }

  if (message.intent === "AMBIGUOUS") {
    return (
      <div className="rounded-xl border border-amber/40 bg-amber/10 p-4">
        <div className="font-semibold text-amber">Cần làm rõ</div>
        <p className="mt-2 whitespace-pre-wrap break-words text-sm text-text">
          {message.answer || "Vui lòng bổ sung thông tin cho câu hỏi."}
        </p>
        <button type="button" onClick={() => onEdit(message.question)} className="mt-3 rounded-md border border-amber/40 px-3 py-1.5 text-xs font-medium text-amber hover:bg-amber/10">
          Sửa câu hỏi
        </button>
      </div>
    );
  }

  if (message.intent === "IRRELEVANT") {
    return (
      <div className="rounded-xl border border-border bg-surface p-4">
        <div className="font-semibold text-textMuted">Ngoài phạm vi</div>
        <p className="mt-2 whitespace-pre-wrap break-words text-sm text-text">
          {message.answer || "Agent chỉ trả lời câu hỏi về dữ liệu T1."}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          {EXAMPLE_QUESTIONS.map((question) => (
            <button
              key={question}
              type="button"
              onClick={() => onUseExample(question)}
              className="rounded-full border border-border px-2.5 py-1 text-xs text-textMuted hover:bg-surfaceHover hover:text-text"
            >
              {question}
            </button>
          ))}
        </div>
      </div>
    );
  }

  if (!message.success || data.length === 0) {
    return (
      <div className="rounded-xl border border-border bg-surface p-4">
        <p className="text-sm text-text">Không tìm thấy kết quả.</p>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-xs text-textMuted">
          <li>Kiểm tra chính tả tên.</li>
          <li>Mở rộng điều kiện tìm kiếm.</li>
        </ul>
        <SqlBlock sql={message.sql} />
      </div>
    );
  }

  return (
    <div className="min-w-0 rounded-xl border border-border bg-surface p-4">
      {isSingleValue ? (
        <div className="rounded-lg bg-bg px-4 py-3">
          <div className="text-xs text-textMuted">{singleColumn}</div>
          <div className="mt-1 break-words font-display text-2xl font-bold text-text">
            {data[0][singleColumn] === null || data[0][singleColumn] === undefined
              ? "—"
              : textValue(data[0][singleColumn])}
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2 text-sm font-medium text-text">
            <TableIcon size={15} aria-hidden="true" />
            {data.length} kết quả
          </div>
          <ResultsTable data={data} />
        </>
      )}
      <SqlBlock sql={message.sql} />
    </div>
  );
}

function MessageItem({ message, onRetry, onEdit, onUseExample }) {
  const isUser = message.role === "user";
  return (
    <article className={clsx("flex min-w-0 gap-3", isUser && "flex-row-reverse")}>
      <div className={clsx(
        "mt-1 flex h-8 w-8 shrink-0 items-center justify-center rounded-full border",
        isUser ? "border-accent/30 bg-accent/10 text-accent" : "border-border bg-surface text-textMuted"
      )}>
        {isUser ? <User size={15} aria-hidden="true" /> : <Bot size={15} aria-hidden="true" />}
      </div>
      <div className={clsx("min-w-0 max-w-[88%] space-y-2 sm:max-w-[82%]", isUser && "flex flex-col items-end")}>
        {isUser ? (
          <div className="max-w-full break-words [overflow-wrap:anywhere] rounded-xl rounded-tr-sm bg-accent px-4 py-3 text-sm leading-relaxed text-white">
            {message.content}
          </div>
        ) : (
          <IntentPanel message={message} onRetry={onRetry} onEdit={onEdit} onUseExample={onUseExample} />
        )}
      </div>
    </article>
  );
}

export default function Agent() {
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [copyStatus, setCopyStatus] = useState("");
  const messagesRef = useRef(null);
  const textareaRef = useRef(null);
  const controllerRef = useRef(null);
  const timeoutRef = useRef(null);
  const abortKindRef = useRef("");
  const sequenceRef = useRef(0);
  const mountedRef = useRef(false);
  const nearBottomRef = useRef(true);
  const busyRef = useRef(false);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      sequenceRef.current += 1;
      window.clearTimeout(timeoutRef.current);
      controllerRef.current?.abort();
      controllerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const element = textareaRef.current;
    if (!element) return;
    element.style.height = "auto";
    element.style.height = `${Math.min(element.scrollHeight, 96)}px`;
    element.style.overflowY = element.scrollHeight > 96 ? "auto" : "hidden";
  }, [input]);

  useEffect(() => {
    if (!nearBottomRef.current) return;
    const element = messagesRef.current;
    if (element) element.scrollTo({ top: element.scrollHeight, behavior: "smooth" });
  }, [messages, loading]);

  const updateAssistantMessage = useCallback((id, update) => {
    if (!mountedRef.current) return;
    setMessages((current) => current.map((message) =>
      message.id === id ? { ...message, ...update } : message
    ));
  }, []);

  const processQuestion = useCallback(async (question, retryMessageId = null) => {
    const trimmed = question.trim().slice(0, MAX_QUESTION_LENGTH);
    if (!trimmed || busyRef.current) return;

    busyRef.current = true;
    const sequence = ++sequenceRef.current;
    const responseId = retryMessageId ?? `assistant-${sequence}`;
    if (retryMessageId) {
      updateAssistantMessage(responseId, { status: "loading", technicalDetails: "", friendlyMessage: "" });
    } else {
      setMessages((current) => [
        ...current,
        { id: `user-${sequence}`, role: "user", content: trimmed },
        { id: responseId, role: "assistant", question: trimmed, status: "loading" },
      ]);
    }
    setInput("");
    setLoading(true);
    abortKindRef.current = "";
    const controller = new AbortController();
    controllerRef.current = controller;
    timeoutRef.current = window.setTimeout(() => {
      if (controllerRef.current === controller) {
        abortKindRef.current = "timeout";
        controller.abort();
      }
    }, REQUEST_TIMEOUT_MS);

    try {
      const response = await api.askAgent(trimmed, { signal: controller.signal });
      if (sequence !== sequenceRef.current || !mountedRef.current) return;
      const intent = textValue(response?.intent).toUpperCase();
      const answer = textValue(response?.answer);
      const technicalDetails = safeDetail(response?.error);
      const data = Array.isArray(response?.data) ? response.data : [];

      if (intent === "CLEAR" && response?.success === true) {
        updateAssistantMessage(responseId, {
          status: "complete",
          intent,
          question: trimmed,
          success: true,
          answer,
          data,
          sql: typeof response.sql === "string" ? response.sql : "",
          technicalDetails: "",
        });
      } else if (intent === "AMBIGUOUS" || intent === "IRRELEVANT") {
        updateAssistantMessage(responseId, {
          status: "complete",
          intent,
          question: trimmed,
          success: response?.success === true,
          answer,
          data: [],
          sql: typeof response.sql === "string" ? response.sql : "",
        });
      } else {
        updateAssistantMessage(responseId, {
          status: "complete",
          intent: "ERROR",
          question: trimmed,
          success: false,
          answer: answer || "Agent chưa thể xử lý câu hỏi này.",
          sql: typeof response?.sql === "string" ? response.sql : "",
          errorKind: responseErrorKind(response?.error),
          technicalDetails,
        });
      }
    } catch (requestError) {
      if (sequence !== sequenceRef.current || !mountedRef.current) return;
      const abortKind = abortKindRef.current;
      if (abortKind === "user") {
        updateAssistantMessage(responseId, {
          status: "stopped",
          question: trimmed,
          technicalDetails: "",
        });
      } else if (abortKind === "timeout") {
        updateAssistantMessage(responseId, {
          status: "transport-error",
          question: trimmed,
          friendlyMessage: "Server đang khởi động hoặc quá tải, thử lại sau.",
          technicalDetails: "Request timed out after 60 seconds.",
          errorKind: "Lỗi kết nối",
        });
      } else {
        updateAssistantMessage(responseId, {
          status: "transport-error",
          question: trimmed,
          friendlyMessage: friendlyTransportError(requestError),
          technicalDetails: safeDetail(requestError?.message || requestError),
          errorKind: "Lỗi",
        });
      }
    } finally {
      window.clearTimeout(timeoutRef.current);
      if (controllerRef.current === controller) {
        controllerRef.current = null;
          busyRef.current = false;
          if (mountedRef.current && sequence === sequenceRef.current) setLoading(false);
      }
      if (mountedRef.current && sequence === sequenceRef.current) textareaRef.current?.focus();
    }
  }, [updateAssistantMessage]);

  function submit(event) {
    event?.preventDefault();
    const question = input.trim();
    if (!question || loading) return;
    processQuestion(question);
  }

  function stopRequest() {
    if (!controllerRef.current) return;
    abortKindRef.current = "user";
    controllerRef.current.abort();
  }

  function clearConversation() {
    sequenceRef.current += 1;
    abortKindRef.current = "user";
    window.clearTimeout(timeoutRef.current);
    controllerRef.current?.abort();
    controllerRef.current = null;
    busyRef.current = false;
    setLoading(false);
    setMessages([]);
    setInput("");
    nearBottomRef.current = true;
    textareaRef.current?.focus();
  }

  function retryMessage(message) {
    if (loading || !message.question) return;
    processQuestion(message.question, message.id);
  }

  function editQuestion(question) {
    setInput(String(question ?? "").slice(0, MAX_QUESTION_LENGTH));
    window.requestAnimationFrame(() => textareaRef.current?.focus());
  }

  function useExample(question) {
    setInput(question);
    window.requestAnimationFrame(() => textareaRef.current?.focus());
  }

  async function copyConversation() {
    const content = messages.map((message) => {
      if (message.role === "user") return `Bạn: ${message.content}`;
      if (message.intent === "CLEAR") return `Agent: ${message.data?.length ?? 0} kết quả`;
      return `Agent: ${message.answer || message.friendlyMessage || message.intent || "Lỗi"}`;
    }).join("\n");
    try {
      await navigator.clipboard.writeText(content);
      setCopyStatus("Đã sao chép");
    } catch {
      setCopyStatus("Không thể sao chép");
    }
    window.setTimeout(() => setCopyStatus(""), 1800);
  }

  const hasUserMessages = messages.some((message) => message.role === "user");
  const characterCount = input.length;

  return (
    <section className="flex h-[calc(100dvh-8rem)] min-h-[360px] flex-col">
      <header className="mb-3 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-text">Analytics Agent</h1>
          <p className="mt-1 text-sm text-textMuted">
            Hỏi về dữ liệu T1 bằng ngôn ngữ tự nhiên.
          </p>
          <p className="mt-1 text-xs text-textMuted">
            Mỗi câu hỏi được xử lý độc lập; hãy nêu rõ tên player/champion/năm.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {messages.length > 0 && (
            <button
              type="button"
              onClick={copyConversation}
              aria-label="Sao chép cuộc trò chuyện"
              className="rounded-lg border border-border p-2 text-textMuted hover:text-text"
            >
              <Copy size={15} aria-hidden="true" />
            </button>
          )}
          <button
            type="button"
            onClick={clearConversation}
            disabled={!messages.length && !loading}
            className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs text-textMuted hover:text-text disabled:cursor-not-allowed disabled:opacity-40"
          >
            <X size={14} aria-hidden="true" />
            Xóa cuộc trò chuyện
          </button>
        </div>
      </header>

      {copyStatus && <p role="status" className="mb-2 text-right text-xs text-textMuted">{copyStatus}</p>}

      {!hasUserMessages && (
        <div className="mb-3 flex flex-wrap gap-2" aria-label="Câu hỏi gợi ý">
          {EXAMPLE_QUESTIONS.map((question) => (
            <button
              key={question}
              type="button"
              onClick={() => useExample(question)}
              className="inline-flex items-center gap-1.5 rounded-full border border-border bg-surface px-3 py-1.5 text-left text-xs text-textMuted transition-colors hover:border-accent/50 hover:text-text"
            >
              <Sparkles size={12} aria-hidden="true" />
              {question}
            </button>
          ))}
        </div>
      )}

      <div
        ref={messagesRef}
        role="log"
        aria-live="polite"
        aria-relevant="additions text"
        aria-label="Tin nhắn với Agent"
        onScroll={(event) => {
          const element = event.currentTarget;
          nearBottomRef.current = element.scrollHeight - element.scrollTop - element.clientHeight < 120;
        }}
        className="min-h-0 flex-1 space-y-4 overflow-y-auto rounded-xl border border-border bg-bg/40 p-3 sm:p-5"
      >
        {messages.length === 0 ? (
          <div className="flex h-full min-h-[240px] flex-col items-center justify-center text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-full border border-border bg-surface text-textMuted">
              <Bot size={20} aria-hidden="true" />
            </div>
            <p className="text-sm font-medium text-text">Bắt đầu truy vấn dữ liệu T1</p>
            <p className="mt-1 max-w-sm text-xs text-textMuted">
              Agent tạo một truy vấn riêng cho mỗi câu hỏi; nội dung các câu trước không được gửi kèm.
            </p>
          </div>
        ) : messages.map((message) => (
          <MessageItem
            key={message.id}
            message={message}
            onRetry={retryMessage}
            onEdit={editQuestion}
            onUseExample={useExample}
          />
        ))}
      </div>

      <form
        onSubmit={submit}
        className="mt-3 shrink-0 border-t border-border bg-bg/95 pb-[env(safe-area-inset-bottom)] pt-3"
      >
        <label htmlFor="agent-question" className="sr-only">Câu hỏi về dữ liệu T1</label>
        <div className="flex items-end gap-2">
          <textarea
            id="agent-question"
            ref={textareaRef}
            value={input}
            maxLength={MAX_QUESTION_LENGTH}
            onChange={(event) => setInput(event.target.value.slice(0, MAX_QUESTION_LENGTH))}
            onKeyDown={(event) => {
              if (event.key === "Enter" && !event.shiftKey) {
                event.preventDefault();
                submit(event);
              }
            }}
            placeholder="Hỏi về dữ liệu T1... (Enter để gửi, Shift + Enter xuống dòng)"
            rows={1}
            disabled={loading}
            className="max-h-24 min-h-11 min-w-0 flex-1 resize-none overflow-y-hidden rounded-xl border border-border bg-surface px-4 py-3 text-sm leading-6 text-text placeholder:text-textMuted focus:border-accent focus:outline-none disabled:opacity-60"
          />
          {loading ? (
            <button
              type="button"
              onClick={stopRequest}
              aria-label="Dừng yêu cầu đang chạy"
              className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-border px-3 text-sm text-textMuted hover:border-loss/50 hover:text-loss"
            >
              <Square size={14} aria-hidden="true" />
              Dừng
            </button>
          ) : (
            <button
              type="submit"
              disabled={!input.trim()}
              aria-label="Gửi câu hỏi"
              className="inline-flex h-11 shrink-0 items-center justify-center rounded-xl bg-accent px-4 text-white transition-colors hover:bg-accent/80 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Send size={16} aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="mt-2 flex min-h-4 items-center justify-between gap-3 text-[11px] text-textMuted">
          <span>Chỉ truy vấn dữ liệu T1 · Kết quả có thể không chính xác tuyệt đối</span>
          {characterCount >= 450 && (
            <span aria-live="polite" className={clsx(characterCount >= MAX_QUESTION_LENGTH ? "text-amber" : "")}>
              {characterCount}/{MAX_QUESTION_LENGTH}
            </span>
          )}
        </div>
      </form>
    </section>
  );
}

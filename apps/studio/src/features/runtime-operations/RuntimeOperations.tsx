import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Play, Square, Trash2 } from "lucide-react";
import { loadRuntimeCatalog, executeRuntimeOperation, readProgress } from "./client";
import { defaultOperation, operationGroup, operationLabel } from "./contracts";
import type { Catalog } from "./contracts";
import { OperationFields, readOperationBody } from "./OperationFields";
import { useDocumentTitle } from "../../site/useDocumentTitle";
import "./runtime-operations.scss";

export function RuntimeOperations() {
  useDocumentTitle("Vận hành AI - LIVENTO");
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [selected, setSelected] = useState("");
  const [group, setGroup] = useState("Dữ liệu sản phẩm");
  const [error, setError] = useState("");
  const [result, setResult] = useState("");
  const [audioURL, setAudioURL] = useState("");
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [status, setStatus] = useState("");
  const navigation = useRef<HTMLElement | null>(null);
  const request = useRef<AbortController | null>(null);
  const operation = catalog?.operations.find((item) => item.id === selected);
  const operations = catalog?.operations.filter((item) => operationGroup(item) === group) || [];

  useEffect(() => {
    let active = true;
    loadRuntimeCatalog()
      .then((value) => {
        if (!active) return;
        setCatalog(value);
        setSelected(
          defaultOperation(
            value.operations.filter((item) => operationGroup(item) === "Dữ liệu sản phẩm"),
          ),
        );
      })
      .catch((reason) => {
        if (active)
          setError(reason instanceof Error ? reason.message : "Không tải được chức năng AI.");
      });
    return () => {
      active = false;
      request.current?.abort();
    };
  }, []);

  useEffect(
    () => () => {
      if (audioURL) URL.revokeObjectURL(audioURL);
    },
    [audioURL],
  );

  useEffect(() => {
    const nav = navigation.current;
    if (!nav) return;
    const revealActiveGroup = () => {
      const active = nav.querySelector<HTMLElement>('[aria-current="page"]');
      if (!active) return;
      const parent = nav.getBoundingClientRect(),
        item = active.getBoundingClientRect();
      if (item.left < parent.left || item.right > parent.right)
        nav.scrollBy({ left: item.left - parent.left - 8 });
    };
    revealActiveGroup();
    const observer = new ResizeObserver(revealActiveGroup);
    observer.observe(nav);
    return () => observer.disconnect();
  }, [catalog, group]);

  function selectGroup(value: string) {
    request.current?.abort();
    setGroup(value);
    setConfirmed(false);
    setResult("");
    setAudioURL("");
    setStatus("");
    setSelected(
      defaultOperation(catalog?.operations.filter((item) => operationGroup(item) === value) || []),
    );
  }

  async function execute(form: HTMLFormElement) {
    if (!operation || !catalog || busy) return;
    if (operation.method === "DELETE" && !confirmed) {
      setConfirmed(true);
      return;
    }
    setError("");
    setResult("");
    setAudioURL("");
    setStatus("");
    const controller = new AbortController();
    request.current = controller;
    try {
      const body = readOperationBody(form, operation, catalog);
      setBusy(true);
      const response = await executeRuntimeOperation(
        { operation_id: operation.id, ...body, idempotency_key: crypto.randomUUID() },
        controller.signal,
      );
      const contentType = response.headers.get("Content-Type") || "";
      if (!response.ok) {
        const details = await response.text();
        setResult(details);
        throw new Error(
          `Thao tác chưa thành công (HTTP ${response.status}). Xem kết quả bên dưới và điều chỉnh thông tin.`,
        );
      }
      if (contentType.startsWith("text/event-stream"))
        await readProgress(response, controller.signal, setResult);
      else if (contentType.startsWith("audio/")) {
        setAudioURL(URL.createObjectURL(await response.blob()));
        setResult("Âm thanh đã sẵn sàng.");
      } else {
        const text = await response.text();
        try {
          setResult(text ? JSON.stringify(JSON.parse(text), null, 2) : "Thao tác đã hoàn tất.");
        } catch {
          setResult(text);
        }
      }
    } catch (reason) {
      if (controller.signal.aborted)
        setStatus("Đã dừng chờ kết quả. Thao tác trên hệ thống AI có thể vẫn đang chạy.");
      else setError(reason instanceof Error ? reason.message : "Không thể thực hiện thao tác.");
    } finally {
      setBusy(false);
      setConfirmed(false);
    }
  }

  return (
    <main className="runtime-operations">
      <header className="runtime-operations__header">
        <a href="/studio">
          <ArrowLeft size={18} /> Trở về Studio
        </a>
        <h1>Vận hành AI</h1>
        <p>
          Quản lý dữ liệu, kịch bản và cấu hình dùng chung của hệ thống AI. Dành cho tài khoản vận
          hành được cấp quyền.
        </p>
      </header>
      {error && (
        <div className="runtime-operations__notice" role="alert">
          {error}
          {!catalog && (
            <p>
              <a href="/dang-nhap?returnTo=%2Fvan-hanh-ai">Đăng nhập bằng tài khoản vận hành</a>
            </p>
          )}
        </div>
      )}
      {!catalog && !error && <p role="status">Đang tải các chức năng AI…</p>}
      {catalog && (
        <div className="runtime-operations__workspace">
          <div className="runtime-operations__groups">
            <p className="runtime-operations__scroll-hint">Vuốt ngang để xem các nhóm chức năng.</p>
            <nav
              ref={navigation}
              className="runtime-operations__navigation"
              aria-label="Nhóm chức năng AI"
            >
              {[...new Set(catalog.operations.map(operationGroup))].map((value) => (
                <button
                  type="button"
                  key={value}
                  aria-current={group === value ? "page" : undefined}
                  disabled={busy}
                  onClick={() => selectGroup(value)}
                >
                  {value}
                </button>
              ))}
            </nav>
          </div>
          <section className="runtime-operations__editor" aria-labelledby="operation-heading">
            <h2 id="operation-heading">{group}</h2>
            <label className="runtime-operations__field">
              <span>Thao tác</span>
              <select
                value={selected}
                disabled={busy}
                onChange={(event) => {
                  setSelected(event.target.value);
                  setConfirmed(false);
                  setResult("");
                  setAudioURL("");
                  setStatus("");
                }}
              >
                {operations.map((item) => (
                  <option key={item.id} value={item.id}>
                    {operationLabel(item)} · {item.path.split("/").slice(3).join("/")}
                  </option>
                ))}
              </select>
            </label>
            {operation && (
              <form
                key={operation.id}
                onChange={() => setConfirmed(false)}
                onSubmit={(event) => {
                  event.preventDefault();
                  void execute(event.currentTarget);
                }}
              >
                <fieldset disabled={busy}>
                  <legend>{operationLabel(operation)}</legend>
                  <OperationFields operation={operation} catalog={catalog} />
                </fieldset>
                {confirmed && (
                  <p role="alert">
                    Kiểm tra lại mã dữ liệu ở trên. Nhấn xác nhận để xóa khỏi hệ thống AI dùng
                    chung.
                  </p>
                )}
                <div className="runtime-operations__actions">
                  <button
                    type="submit"
                    disabled={busy}
                    className={
                      operation.method === "DELETE" ? "runtime-operations__delete" : undefined
                    }
                  >
                    {operation.method === "DELETE" ? <Trash2 size={17} /> : <Play size={17} />}
                    {busy
                      ? "Đang thực hiện…"
                      : confirmed
                        ? "Xác nhận xóa dữ liệu này"
                        : operationLabel(operation)}
                  </button>
                  {busy && (
                    <button type="button" onClick={() => request.current?.abort()}>
                      <Square size={17} /> Dừng chờ kết quả
                    </button>
                  )}
                </div>
              </form>
            )}
            <p role="status" className="runtime-operations__status">
              {status}
            </p>
            {audioURL && <audio controls src={audioURL} aria-label="Nghe thử giọng AI" />}
            {result && (
              <section className="runtime-operations__result" aria-label="Kết quả thao tác">
                <h3>Kết quả</h3>
                <pre tabIndex={0}>{result}</pre>
              </section>
            )}
          </section>
        </div>
      )}
    </main>
  );
}

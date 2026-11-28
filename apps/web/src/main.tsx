import { lazy, Suspense, useEffect, useRef, useState } from "react";
import SiteHeader from "./site-header";
import { createRoot } from "react-dom/client";
import { exampleBoard } from "../../../examples/board";
import type { Board } from "../../../packages/board-model/index";
import { convert } from "../../../packages/excalidraw-converter/index";
import CaptureTester from "./capture-tester";
import {
  connectLocalHelper,
  type CreatedArchive,
  type LocalBoard,
  type LocalHelper,
  type LocalVerification,
  saveArchive,
} from "./local-helper";
import "./style.css";
import "./landing.css";
import ArchiveExplorer from "./archive-explorer";
Object.assign(window, { EXCALIDRAW_ASSET_PATH: "/vendor/excalidraw/" });
const Editor = lazy(() => import("./editor"));

// Freeform stores times as seconds since 2001-01-01 (Apple reference date).
const APPLE_EPOCH_OFFSET = 978_307_200;
function freeformDate(seconds: number) {
  return new Date((seconds + APPLE_EPOCH_OFFSET) * 1000).toLocaleDateString();
}

type ArchiveStep =
  | "connecting"
  | "offline"
  | "ready"
  | "scanning"
  | "boards"
  | "creating"
  | "created"
  | "verifying"
  | "verified"
  | "error";

function LocalArchive() {
  const connectionPending = useRef(false);
  const autoConnectStarted = useRef(false);
  const [step, setStep] = useState<ArchiveStep>("offline");
  const [helper, setHelper] = useState<LocalHelper>();
  const [boards, setBoards] = useState<LocalBoard[]>([]);
  const [selected, setSelected] = useState<LocalBoard>();
  const [archive, setArchive] = useState<CreatedArchive>();
  const [verification, setVerification] = useState<LocalVerification>();
  const [message, setMessage] = useState("");

  async function connect(retry = true) {
    if (connectionPending.current) return;
    connectionPending.current = true;
    setStep("connecting");
    setMessage("");
    try {
      const attempts = retry ? 12 : 1;
      for (let attempt = 0; attempt < attempts; attempt += 1) {
        try {
          const connected = await connectLocalHelper();
          setHelper(connected);
          setStep("ready");
          return;
        } catch {
          if (attempt + 1 < attempts)
            await new Promise((resolve) => window.setTimeout(resolve, 750));
        }
      }
      setHelper(undefined);
      setStep("offline");
    } finally {
      connectionPending.current = false;
    }
  }

  useEffect(() => {
    const activate = () => {
      if (window.location.hash === "#archive" && !autoConnectStarted.current) {
        autoConnectStarted.current = true;
        void connect();
      }
    };
    window.addEventListener("hashchange", activate);
    const timer = window.setTimeout(activate, 350);
    return () => {
      window.removeEventListener("hashchange", activate);
      window.clearTimeout(timer);
    };
  }, []);

  async function scan() {
    if (!helper) return connect();
    setStep("scanning");
    setMessage("");
    try {
      const catalog = await helper.scan();
      setBoards(catalog.boards);
      setSelected(undefined);
      setStep("boards");
      if (!catalog.boards.length)
        setMessage("No Freeform boards were found on this Mac.");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Freeform could not be scanned.",
      );
      setStep("error");
    }
  }

  async function create() {
    if (!helper || !selected) return;
    setStep("creating");
    setMessage("");
    try {
      setArchive(await helper.create(selected));
      setStep("created");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "The archive could not be created.",
      );
      setStep("error");
    }
  }

  async function verify() {
    if (!helper || !archive) return;
    setStep("verifying");
    try {
      const report = await helper.verify(archive.bytes);
      setVerification(report);
      setStep(report.valid ? "verified" : "error");
      if (!report.valid) setMessage(report.errors.join(" "));
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "The archive could not be verified.",
      );
      setStep("error");
    }
  }

  const selectedName = selected?.displayName ?? "Freeform board";
  const helperState =
    step === "connecting"
      ? "Starting"
      : step === "error"
        ? "Error"
        : helper
          ? "Connected"
          : "Not installed / not running";
  return (
    <div className="archive-utility" data-step={step}>
      <div className="utility-topline">
        <span
          className={`utility-light ${helper ? "connected" : ""} ${step === "error" ? "error" : ""}`}
        />
        {helperState}
        <span className="utility-local">On this Mac</span>
      </div>
      {step === "connecting" && (
        <div className="utility-center">
          <span className="utility-icon" aria-hidden="true">
            ⌁
          </span>
          <h3>Starting the helper…</h3>
          <p>Retrying the private connection on this Mac.</p>
        </div>
      )}
      {step === "offline" && (
        <div className="utility-center">
          <span className="utility-icon offline" aria-hidden="true">
            ↓
          </span>
          <h3>Install or open the helper</h3>
          <p>
            Allow Local Network Access to connect to the helper on this Mac.
            Your boards stay here.
          </p>
          <div className="utility-actions">
            <a className="button" href="/mac-helper">
              Download helper
            </a>
            <button className="secondary" onClick={() => void connect()}>
              I opened it · connect
            </button>
          </div>
        </div>
      )}
      {step === "ready" && (
        <div className="utility-center">
          <span className="utility-icon success" aria-hidden="true">
            ✓
          </span>
          <h3>Helper connected</h3>
          <p>Freeform stays on this Mac.</p>
          <button onClick={scan}>Scan Freeform</button>
        </div>
      )}
      {step === "scanning" && (
        <div className="utility-center">
          <span className="utility-icon activity" aria-hidden="true" />
          <h3>Scanning Freeform…</h3>
          <p>Making a stable read-only snapshot.</p>
        </div>
      )}
      {step === "boards" && (
        <div className="utility-content">
          <div className="utility-heading">
            <div>
              <span className="success-mark">✓</span>
              <h3>
                {boards.length} {boards.length === 1 ? "board" : "boards"} found
              </h3>
            </div>
            <button className="quiet-action" onClick={scan}>
              Scan again
            </button>
          </div>
          <div className="board-list">
            {boards.map((board) => (
              <button
                key={board.id}
                className={`board-row ${selected?.id === board.id ? "selected" : ""}`}
                onClick={() => setSelected(board)}
                aria-pressed={selected?.id === board.id}
              >
                <span className="board-thumb">
                  <i />
                  <i />
                  <i />
                </span>
                <span>
                  <strong>{board.displayName}</strong>
                  <small>
                    {board.modifiedAt
                      ? `Modified ${freeformDate(board.modifiedAt)} · `
                      : ""}
                    {board.objectCount} objects · {board.assetReferenceCount}{" "}
                    assets
                  </small>
                </span>
                <span className="radio-mark">
                  {selected?.id === board.id ? "✓" : ""}
                </span>
              </button>
            ))}
          </div>
          {message && <p className="utility-message">{message}</p>}
          <button disabled={!selected} onClick={create}>
            Create local archive
          </button>
        </div>
      )}
      {step === "creating" && (
        <div className="utility-content">
          <span className="utility-kicker">Creating {selectedName}</span>
          <h3>Packaging your board…</h3>
          <ul className="progress-list">
            <li className="done">✓ Board data copied</li>
            <li className="done">✓ Original assets preserved</li>
            <li className="active">
              <span /> Creating integrity hashes
            </li>
            <li>Archive packaged</li>
          </ul>
        </div>
      )}
      {step === "created" && (
        <div className="utility-content result-state">
          <div className="result-label">
            <span className="result-icon">✓</span>
            <span className="utility-kicker">{archive?.filename}</span>
          </div>
          <h3>Archive created</h3>
          <p>Your board and original referenced files are ready.</p>
          <div className="utility-actions">
            <button
              className="secondary"
              onClick={() => archive && saveArchive(archive)}
            >
              Save archive
            </button>
            <button onClick={verify}>Verify now</button>
          </div>
        </div>
      )}
      {step === "verifying" && (
        <div className="utility-center">
          <span className="utility-icon activity" aria-hidden="true" />
          <h3>Verifying archive…</h3>
          <p>Checking every manifest hash locally.</p>
        </div>
      )}
      {step === "verified" && verification && (
        <div className="utility-content result-state">
          <div className="result-label">
            <span className="result-icon">✓</span>
            <span className="utility-kicker">{archive?.filename}</span>
          </div>
          <h3>Archive verified</h3>
          <div className="proof-grid">
            <span>
              <strong>{verification.filesChecked}</strong> files intact
            </span>
            <span>
              <strong>{verification.assetsVerified}</strong> assets verified
            </span>
          </div>
          <p>No missing or corrupted files.</p>
          <div className="utility-actions">
            <button
              className="secondary"
              onClick={() => archive && saveArchive(archive)}
            >
              Save archive
            </button>
            <button className="quiet-action" onClick={scan}>
              Another board
            </button>
          </div>
        </div>
      )}
      {step === "error" && (
        <div className="utility-center error-state">
          <span className="utility-icon offline" aria-hidden="true">
            !
          </span>
          <h3>That did not work</h3>
          <p>{message}</p>
          <button onClick={() => void connect()}>Reconnect helper</button>
        </div>
      )}
      <p className="utility-disclosure">
        Local only. The live Freeform database is never modified.
      </p>
    </div>
  );
}

function HeroBoard() {
  return (
    <div className="eject-stage" aria-hidden="true">
      <div className="eject-board">
        <div className="eject-board-bar">
          <i />
          <i />
          <i />
          <span>Project plan · Freeform</span>
        </div>
        <svg viewBox="0 0 440 280" className="eject-canvas">
          <defs>
            <marker
              id="eject-arrow"
              viewBox="0 0 10 10"
              refX="8"
              refY="5"
              markerWidth="7"
              markerHeight="7"
              orient="auto-start-reverse"
            >
              <path d="M0 0L10 5L0 10z" fill="#4c6b55" />
            </marker>
          </defs>
          <g className="eject-shape s1">
            <rect
              x="28"
              y="34"
              width="118"
              height="66"
              rx="12"
              fill="#fffdf6"
              stroke="#2f4f3a"
              strokeWidth="1.6"
            />
            <text x="87" y="72" textAnchor="middle">
              Research
            </text>
          </g>
          <g className="eject-shape s2">
            <rect
              x="186"
              y="34"
              width="118"
              height="66"
              rx="33"
              fill="#e3ecdc"
              stroke="#2f4f3a"
              strokeWidth="1.6"
            />
            <text x="245" y="72" textAnchor="middle">
              Prototype
            </text>
          </g>
          <g className="eject-shape s3">
            <rect
              x="186"
              y="164"
              width="118"
              height="66"
              rx="12"
              fill="#fffdf6"
              stroke="#2f4f3a"
              strokeWidth="1.6"
            />
            <text x="245" y="202" textAnchor="middle">
              Ship it
            </text>
          </g>
          <path
            d="M146 67H182"
            stroke="#4c6b55"
            strokeWidth="1.6"
            fill="none"
            markerEnd="url(#eject-arrow)"
          />
          <path
            d="M245 100V160"
            stroke="#4c6b55"
            strokeWidth="1.6"
            fill="none"
            markerEnd="url(#eject-arrow)"
          />
          <g className="eject-shape s4">
            <rect
              x="330"
              y="30"
              width="86"
              height="86"
              fill="#f7dd84"
              transform="rotate(4 373 73)"
            />
            <text x="373" y="68" textAnchor="middle" className="note">
              Keep the
            </text>
            <text x="373" y="86" textAnchor="middle" className="note">
              originals!
            </text>
          </g>
          <path
            className="eject-ink"
            d="M40 210c22-26 44 22 66-4s40 10 58-6"
            stroke="#b4563b"
            strokeWidth="3"
            strokeLinecap="round"
            fill="none"
          />
          <g className="eject-shape s5">
            <rect
              x="330"
              y="160"
              width="86"
              height="72"
              rx="8"
              fill="#d9e2ea"
              stroke="#5a6f80"
              strokeWidth="1.2"
            />
            <path d="M342 220l18-22 14 14 10-10 20 18z" fill="#8aa1b3" />
            <circle cx="398" cy="178" r="7" fill="#f2f5f7" />
          </g>
        </svg>
      </div>
      <div className="eject-file eject-file-edit">
        <span className="eject-file-icon">✎</span>
        <span>
          <strong>board.excalidraw</strong>
          <small>Editable · shapes, text, arrows</small>
        </span>
      </div>
      <div className="eject-file eject-file-archive">
        <span className="eject-file-icon">✓</span>
        <span>
          <strong>Project plan.boardejectarchive</strong>
          <small>Verified · 10 files, 8 assets</small>
        </span>
      </div>
    </div>
  );
}

const steps = {
  export: ["Copy in Freeform", "Import with the helper", "Edit in Excalidraw"],
  archive: ["Scan your boards", "Create an archive", "Verify every file"],
};

function StepRail({ items }: { items: string[] }) {
  return (
    <ol className="step-rail">
      {items.map((item, index) => (
        <li key={item}>
          <span>{index + 1}</span>
          {item}
        </li>
      ))}
    </ol>
  );
}

function App() {
  const [board, setBoard] = useState<Board>();
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  function example() {
    setBoard(exampleBoard);
    setStatus("Demo loaded. Move a shape or edit text to see the result.");
    window.setTimeout(
      () =>
        document.getElementById("result")?.scrollIntoView({ block: "center" }),
      0,
    );
  }
  function parse(source: string) {
    if (source.length > 45 * 1024 * 1024) {
      setStatus("Capture is too large. Maximum 45 MiB.");
      return;
    }
    setBusy(true);
    setStatus("Reading your board…");
    const worker = new Worker(new URL("./worker.ts", import.meta.url), {
      type: "module",
    });
    const finish = () => {
      worker.terminate();
      clearTimeout(timer);
      setBusy(false);
    };
    const timer = window.setTimeout(() => {
      finish();
      setStatus("Decoding exceeded 15 seconds. Try a smaller selection.");
    }, 15000);
    worker.onmessage = ({ data }) => {
      finish();
      if (data.board) {
        setBoard(data.board);
        setStatus("Capture inspected. Review conversion details below.");
      } else setStatus(data.error);
    };
    worker.onerror = () => {
      finish();
      setStatus("Decoder could not start. Refresh and try again.");
    };
    worker.postMessage(source);
  }
  async function importCopiedSelection() {
    setBusy(true);
    setStatus("Connecting to the Mac helper…");
    try {
      const helper = await connectLocalHelper();
      setStatus("Helper connected. Reading your copied selection…");
      parse(await helper.capture());
    } catch (error) {
      setBusy(false);
      setStatus(
        error instanceof Error
          ? error.message
          : "The copied Freeform selection could not be imported.",
      );
    }
  }
  function download() {
    if (!board) return;
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(convert(board), null, 2)], {
        type: "application/json",
      }),
    );
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = "board.excalidraw";
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  return (
    <>
      <a className="skip-link" href="#main-content">
        Skip to content
      </a>
      {editing && board && (
        <Suspense
          fallback={
            <p className="visually-hidden" role="status">
              Loading editor
            </p>
          }
        >
          <Editor document={convert(board)} onClose={() => setEditing(false)} />
        </Suspense>
      )}
      <SiteHeader />
      <main className="landing" id="main-content" tabIndex={-1}>
        <section className="hero product-hero" aria-labelledby="hero-title">
          <div className="hero-copy">
            <span className="preview-badge">
              <span /> Open source · v0.0.5
            </span>
            <h1 id="hero-title">
              Your Freeform boards, <span>actually yours.</span>
            </h1>
            <p className="intro">
              Turn Apple Freeform boards into editable Excalidraw files, or keep
              a verified archive with every original image and file.
            </p>
            <div className="actions hero-actions">
              <a className="button" href="#export">
                Export to Excalidraw <span>↗</span>
              </a>
              <a className="button secondary" href="#archive">
                Archive a board <span>↓</span>
              </a>
            </div>
            <ul className="hero-note">
              <li>Runs on your Mac</li>
              <li>No account</li>
              <li>No uploads</li>
            </ul>
          </div>
          <HeroBoard />
        </section>

        <section
          className="choice-grid"
          aria-label="Choose a BoardEject workflow"
        >
          <article className="product-card" id="export">
            <span className="card-number">01</span>
            <div className="product-card-copy">
              <h2>Export to Excalidraw.</h2>
              <p>Copy in Freeform, then import with the Mac helper.</p>
              <StepRail items={steps.export} />
              <div className="actions">
                <button onClick={importCopiedSelection} disabled={busy}>
                  {busy ? "Importing…" : "Import copied selection"}
                </button>
                <button className="secondary" onClick={example} disabled={busy}>
                  Try example <span>↗</span>
                </button>
              </div>
              <p role="status" className="status">
                {status}
              </p>
              <a className="helper-link" href="/mac-helper">
                Install the Mac helper →
              </a>
              <details className="capture-fallback">
                <summary>Capture-file fallback</summary>
                <button
                  className="secondary"
                  onClick={() => file.current?.click()}
                  disabled={busy}
                >
                  Choose capture file
                </button>
                <input
                  hidden
                  ref={file}
                  type="file"
                  accept=".boardeject,application/json"
                  onChange={async (event) => {
                    const selected = event.target.files?.[0];
                    if (!selected) return;
                    if (selected.size > 45 * 1024 * 1024)
                      setStatus("Capture exceeds 45 MiB.");
                    else parse(await selected.text());
                    event.target.value = "";
                  }}
                />
              </details>
            </div>
            <figure className="demo compact-demo" id="demo">
              <video
                controls
                muted
                playsInline
                preload="metadata"
                poster="/media/demo-poster.png"
                aria-label="Demo: moving a card, following connectors, and editing text in Excalidraw"
              >
                <source src="/media/demo.mp4" type="video/mp4" />
              </video>
              <figcaption>
                <span>Demo · Example board</span>
              </figcaption>
            </figure>
          </article>

          <article className="product-card archive-card" id="archive">
            <span className="card-number">02</span>
            <div className="product-card-copy">
              <h2>Archive your board.</h2>
              <p>Keep your board and original files in one verified archive.</p>
              <StepRail items={steps.archive} />
              <p className="fine">
                Freeform 4.5 verified. Restore is not supported.
              </p>
            </div>
            <LocalArchive />
            <p className="fine">
              <a href="/open">Already have an archive? Open it →</a>
            </p>
          </article>
        </section>
        {board && (
          <section
            className="result"
            id="result"
            aria-label="Conversion result"
          >
            <div className="result-heading">
              <div className="eyebrow">
                {board.source === "synthetic-example"
                  ? "SYNTHETIC EXAMPLE"
                  : "CAPTURE REPORT"}
              </div>
              <h2>
                {board.nodes.length
                  ? `${board.nodes.length} editable ${board.nodes.length === 1 ? "element" : "elements"}`
                  : "No safely convertible elements"}
              </h2>
            </div>
            <p>
              {
                board.issues.filter((item) => item.severity === "unsupported")
                  .length
              }{" "}
              unsupported findings · {board.sourceItems} source elements
            </p>
            {board.nodes.length > 0 && (
              <>
                <div className="preview" aria-label="Converted board preview">
                  <svg
                    viewBox="0 0 820 490"
                    role="img"
                    aria-label="Editable example showing connected cards and a sticky note"
                  >
                    {board.nodes.map((node) =>
                      node.kind === "text" ? (
                        <text
                          key={node.id}
                          x={node.bounds.x}
                          y={node.bounds.y + node.fontSize}
                          fontSize={node.fontSize}
                          fill={node.appearance.stroke}
                        >
                          {node.text.split("\n").map((line, i) => (
                            <tspan
                              key={i}
                              x={node.bounds.x}
                              dy={i ? node.fontSize * 1.25 : 0}
                            >
                              {line}
                            </tspan>
                          ))}
                        </text>
                      ) : node.kind === "rectangle" ? (
                        <rect
                          key={node.id}
                          x={node.bounds.x}
                          y={node.bounds.y}
                          width={node.bounds.width}
                          height={node.bounds.height}
                          fill={node.appearance.fill}
                          stroke={node.appearance.stroke}
                        />
                      ) : node.kind === "ellipse" ? (
                        <ellipse
                          key={node.id}
                          cx={node.bounds.x + node.bounds.width / 2}
                          cy={node.bounds.y + node.bounds.height / 2}
                          rx={node.bounds.width / 2}
                          ry={node.bounds.height / 2}
                          fill={node.appearance.fill}
                          stroke={node.appearance.stroke}
                        />
                      ) : node.kind === "diamond" ? (
                        <polygon
                          key={node.id}
                          points={[
                            [
                              node.bounds.x + node.bounds.width / 2,
                              node.bounds.y,
                            ],
                            [
                              node.bounds.x + node.bounds.width,
                              node.bounds.y + node.bounds.height / 2,
                            ],
                            [
                              node.bounds.x + node.bounds.width / 2,
                              node.bounds.y + node.bounds.height,
                            ],
                            [
                              node.bounds.x,
                              node.bounds.y + node.bounds.height / 2,
                            ],
                          ]
                            .map((point) => point.join(","))
                            .join(" ")}
                          fill={node.appearance.fill}
                          stroke={node.appearance.stroke}
                        />
                      ) : node.kind === "arrow" ? (
                        <path
                          key={node.id}
                          d={`M${node.start.join(",")} L${node.end.join(",")} m-8,-5 l8,5 l-8,5`}
                          fill="none"
                          stroke={node.appearance.stroke}
                        />
                      ) : node.kind === "ink" ? (
                        <polyline
                          key={node.id}
                          points={node.points
                            .map(
                              ([x, y]) =>
                                `${x + node.bounds.x},${y + node.bounds.y}`,
                            )
                            .join(" ")}
                          fill="none"
                          stroke={node.appearance.stroke}
                          strokeWidth="2"
                        />
                      ) : null,
                    )}
                  </svg>
                </div>
                <div className="actions">
                  <button onClick={() => setEditing(true)}>
                    Open in Excalidraw ↗
                  </button>
                  <button className="secondary" onClick={download}>
                    Download .excalidraw ↓
                  </button>
                </div>
              </>
            )}
            {board.source !== "synthetic-example" && (
              <details open={!board.nodes.length}>
                <summary>Conversion details ({board.issues.length})</summary>
                <ul>
                  {board.issues.map((issue, i) => (
                    <li key={i}>
                      <strong>{issue.severity}</strong>: {issue.message}
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </section>
        )}
        <section className="trust-strip" aria-labelledby="trust-title">
          <h2 id="trust-title" className="section-title">
            Built so your boards never leave.
          </h2>
          <div className="trust-grid">
            <article>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M12 3l7 3v6c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6z" />
                <path d="M9 12l2 2 4-4" />
              </svg>
              <strong>Stays on your device</strong>
              <p>
                Conversion runs in your browser and a small helper on your Mac.
                Nothing is uploaded, and there is no account.
              </p>
            </article>
            <article>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M4 20l4-1 11-11-3-3L5 16z" />
                <path d="M14 7l3 3" />
              </svg>
              <strong>Useful output</strong>
              <p>
                Real Excalidraw shapes, text and connected arrows you can keep
                editing, not a flattened picture.
              </p>
            </article>
            <article>
              <svg viewBox="0 0 24 24" aria-hidden="true">
                <path d="M8 6l-5 6 5 6" />
                <path d="M16 6l5 6-5 6" />
              </svg>
              <strong>Open source</strong>
              <p>
                MIT licensed. Read the code, check the archive format, or run it
                yourself.
              </p>
            </article>
          </div>
        </section>

        <section
          className="support-compact"
          id="preview-status"
          aria-labelledby="preview-title"
        >
          <div>
            <h2 id="preview-title">What’s supported?</h2>
            <p>
              Some elements are approximated or unsupported. Review your result.
            </p>
          </div>
          <div className="support-matrix">
            <div>
              <span className="pill ok">Supported</span>
              <p>
                Shapes, text, tables, images, ink, connectors and nested groups
              </p>
            </div>
            <div>
              <span className="pill approx">Approximated</span>
              <p>Some styling, curved geometry and pen pressure</p>
            </div>
            <div>
              <span className="pill no">Not supported</span>
              <p>Restoring into Freeform, iCloud write-back, unknown schemas</p>
            </div>
          </div>
          <details className="technical-details">
            <summary>View technical details</summary>
            <p>
              Editable export supports verified shapes, text, tables, assets,
              ink, connector and nested-group subsets. Some styling and geometry
              are approximated. Freeform 4.5 version-7 boards are supported only
              through documented fixture-backed paths. Apple Pencil pressure and
              erased ink still need iPad-originated validation in{" "}
              <a
                href="https://github.com/royalpinto007/boardeject/issues/20"
                target="_blank"
                rel="noopener noreferrer"
              >
                issue #20 ↗
              </a>
              .
            </p>
            <p>
              Local archive supports the exact verified Freeform 4.5 schema.
              Unknown schemas fail safely. Restore, write-back and iCloud
              manipulation are unavailable. Database-native records are not
              reconstructed into an unverified Excalidraw payload.
            </p>
            <div className="detail-links">
              <a href="/support">Support and limitations →</a>
              <a
                href="https://github.com/royalpinto007/boardeject/issues"
                target="_blank"
                rel="noopener noreferrer"
              >
                Open issues ↗
              </a>
            </div>
          </details>
        </section>
        <section className="cta-band" aria-labelledby="cta-title">
          <h2 id="cta-title">Get your boards out today.</h2>
          <p>
            Free, open source and local. Install the helper once, then export or
            archive any board.
          </p>
          <div className="actions">
            <a className="button" href="/mac-helper">
              Get the Mac helper
            </a>
            <a
              className="button secondary"
              href="https://github.com/royalpinto007/boardeject"
              target="_blank"
              rel="noopener noreferrer"
            >
              View on GitHub ↗
            </a>
          </div>
        </section>
        <footer className="site-footer">
          <div>
            <a href="/" className="brand">
              <img src="/favicon.svg" width="30" height="30" alt="" />
              BoardEject
            </a>
            <p>Your board. Your format.</p>
          </div>
          <div className="footer-links">
            <a href="/mac-helper">Mac helper</a>
            <a href="/privacy">Privacy</a>
            <a href="/terms">Terms</a>
            <a
              target="_blank"
              rel="noopener noreferrer"
              href="https://github.com/royalpinto007/boardeject"
            >
              Source code ↗
            </a>
            <a
              href="https://www.buymeacoffee.com/royalpinto007"
              target="_blank"
              rel="noopener noreferrer"
            >
              Buy me a coffee ↗
            </a>
          </div>
          <p className="footer-disclaimer">
            Independent open-source project. Not affiliated with Apple or
            Excalidraw.
          </p>
        </footer>
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  /^\/open\/?$/.test(location.pathname) ? (
    <ArchiveExplorer />
  ) : /^\/test-capture\/?$/.test(location.pathname) ? (
    <CaptureTester />
  ) : (
    <App />
  ),
);

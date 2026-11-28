const links = [
  { href: "/#export", label: "Export" },
  { href: "/#archive", label: "Archive" },
  { href: "/open", label: "Open archive" },
  { href: "/test-capture", label: "Test a capture" },
];
const source = "https://github.com/royalpinto007/boardeject";

function GitHubMark() {
  return (
    <svg viewBox="0 0 16 16" aria-hidden="true">
      <path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82.64-.18 1.32-.27 2-.27.68 0 1.36.09 2 .27 1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.013 8.013 0 0016 8c0-4.42-3.58-8-8-8z" />
    </svg>
  );
}

export default function SiteHeader({ current }: { current?: string }) {
  const item = (link: (typeof links)[number]) => (
    <a
      key={link.href}
      href={link.href}
      aria-current={current === link.href ? "page" : undefined}
    >
      {link.label}
    </a>
  );
  return (
    <header className="topbar">
      <div className="topbar-inner">
        <a className="brand" href="/">
          <img src="/favicon.svg" width="30" height="30" alt="" />
          BoardEject
        </a>
        <nav className="topbar-nav" aria-label="Main navigation">
          {links.map(item)}
        </nav>
        <div className="topbar-actions">
          <a
            className="topbar-github"
            href={source}
            target="_blank"
            rel="noopener noreferrer"
            aria-label="BoardEject source code on GitHub"
          >
            <GitHubMark />
            GitHub
          </a>
          <a className="topbar-cta" href="/mac-helper">
            <span className="full">Get the Mac helper</span>
            <span className="short">Get helper</span>
          </a>
          <details className="topbar-menu">
            <summary aria-label="Open menu">
              <span />
            </summary>
            <nav
              aria-label="Menu"
              onClick={(event) =>
                event.currentTarget.closest("details")?.removeAttribute("open")
              }
            >
              {links.map(item)}
              <a href={source} target="_blank" rel="noopener noreferrer">
                GitHub ↗
              </a>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}

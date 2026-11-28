// Shared top navigation behaviour for every BoardEject page.
// Works with markup that is already in the page or rendered later by React.
(() => {
  const menus = () => document.querySelectorAll(".topbar-menu[open]");
  const close = (except) => {
    for (const menu of menus()) if (menu !== except) menu.open = false;
  };

  document.addEventListener("keydown", (event) => {
    if (event.key !== "Escape") return;
    const open = document.querySelector(".topbar-menu[open]");
    if (!open) return;
    close();
    open.querySelector("summary")?.focus();
  });

  document.addEventListener("click", (event) => {
    const target = event.target instanceof Element ? event.target : null;
    const menu = target?.closest(".topbar-menu");
    if (!menu) return close();
    if (target.closest("nav a")) menu.open = false;
  });

  document.addEventListener(
    "toggle",
    (event) => {
      const menu = event.target;
      if (!(menu instanceof HTMLDetailsElement)) return;
      if (!menu.classList.contains("topbar-menu")) return;
      menu
        .querySelector("summary")
        ?.setAttribute("aria-label", menu.open ? "Close menu" : "Open menu");
      if (menu.open) close(menu);
    },
    true,
  );

  const markCurrent = () => {
    const path = location.pathname.replace(/\/$/, "") || "/";
    for (const link of document.querySelectorAll(
      ".topbar-nav a, .topbar-menu nav a",
    )) {
      const href = link.getAttribute("href") ?? "";
      if (href.startsWith("http") || href.includes("#")) continue;
      if (href === path) link.setAttribute("aria-current", "page");
    }
  };
  if (document.readyState === "loading")
    document.addEventListener("DOMContentLoaded", markCurrent);
  else markCurrent();
})();

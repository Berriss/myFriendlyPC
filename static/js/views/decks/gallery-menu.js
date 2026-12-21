// Native disclosure controls keep gallery actions keyboard accessible.
export function bindGalleryMenus(host) {
  for (const menu of host.querySelectorAll(".deck-gallery-more")) {
    menu.addEventListener("keydown", event => {
      if (event.key !== "Escape" || !menu.open) return;
      event.preventDefault();
      event.stopPropagation();
      menu.open = false;
      menu.querySelector("summary").focus();
    });
    menu.addEventListener("toggle", () => {
      if (!menu.open) return;
      for (const other of host.querySelectorAll(".deck-gallery-more[open]")) {
        if (other !== menu) other.open = false;
      }
    });
  }
}

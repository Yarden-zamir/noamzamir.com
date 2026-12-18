interface Slide {
  src: string;
  caption: string;
}

/** One shared photo viewer: any link marked `data-lightbox-item` inside a `data-lightbox-group` opens it. */
export function initLightbox(): void {
  const dialog = document.querySelector<HTMLDialogElement>("#lightbox");
  if (!dialog) return;
  const img = dialog.querySelector<HTMLImageElement>("[data-lightbox-img]")!;
  const caption = dialog.querySelector<HTMLElement>("[data-lightbox-caption]")!;
  const counter = dialog.querySelector<HTMLElement>("[data-lightbox-counter]")!;
  const prev = dialog.querySelector<HTMLButtonElement>("[data-lightbox-prev]")!;
  const next = dialog.querySelector<HTMLButtonElement>("[data-lightbox-next]")!;
  const rtl = document.documentElement.dir === "rtl";

  let slides: Slide[] = [];
  let index = 0;
  let opener: HTMLElement | null = null;

  const preload = (i: number) => {
    const slide = slides[(i + slides.length) % slides.length];
    if (slide) new Image().src = slide.src;
  };

  const show = (i: number) => {
    if (!slides.length) return;
    index = (i + slides.length) % slides.length;
    const slide = slides[index]!;
    img.classList.add("is-loading");
    img.onload = () => img.classList.remove("is-loading");
    img.src = slide.src;
    img.alt = slide.caption;
    caption.textContent = slide.caption;
    counter.textContent = `${index + 1} / ${slides.length}`;
    const single = slides.length < 2;
    prev.hidden = single;
    next.hidden = single;
    preload(index + 1);
    preload(index - 1);
  };

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey) return;
    const link = (event.target as Element | null)?.closest<HTMLElement>("[data-lightbox-item]");
    if (!link) return;
    const group = link.closest("[data-lightbox-group]");
    if (!group) return;
    event.preventDefault();
    const items = [...group.querySelectorAll<HTMLElement>("[data-lightbox-item]")];
    slides = items.map((el) => ({
      src: el.getAttribute("href") ?? el.dataset.src ?? "",
      caption: el.dataset.caption ?? "",
    }));
    opener = link;
    show(items.indexOf(link));
    if (!dialog.open) dialog.showModal();
    next.focus({ preventScroll: true });
  });

  prev.addEventListener("click", () => show(index - 1));
  next.addEventListener("click", () => show(index + 1));
  dialog.querySelector("[data-lightbox-close]")?.addEventListener("click", () => dialog.close());

  // A click on the dark area outside the photo and controls closes the viewer.
  dialog.addEventListener("click", (event) => {
    const target = event.target as Element;
    if (target.matches("[data-lightbox-stage], figure")) dialog.close();
  });

  dialog.addEventListener("keydown", (event) => {
    if (event.key === "ArrowRight") show(index + (rtl ? -1 : 1));
    else if (event.key === "ArrowLeft") show(index + (rtl ? 1 : -1));
    else if (event.key === "Home") show(0);
    else if (event.key === "End") show(slides.length - 1);
    else return;
    event.preventDefault();
  });

  let startX = 0;
  let startY = 0;
  dialog.addEventListener(
    "touchstart",
    (event) => {
      const touch = event.touches[0];
      if (!touch) return;
      startX = touch.clientX;
      startY = touch.clientY;
    },
    { passive: true },
  );
  dialog.addEventListener(
    "touchend",
    (event) => {
      const touch = event.changedTouches[0];
      if (!touch) return;
      const dx = touch.clientX - startX;
      const dy = touch.clientY - startY;
      if (Math.abs(dx) < 50 || Math.abs(dx) < Math.abs(dy)) return;
      const forward = dx < 0 !== rtl;
      show(index + (forward ? 1 : -1));
    },
    { passive: true },
  );

  dialog.addEventListener("close", () => {
    img.removeAttribute("src");
    opener?.focus({ preventScroll: true });
    opener = null;
  });
}

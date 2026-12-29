// Pass this self-contained function to the browser. A scale above 1 changes
// inline styles for the lifetime of a disposable document. Never apply twice.
export function startTextCheck({ targets, scale = 1 }) {
  if (!Number.isFinite(scale) || scale < 1 || !Array.isArray(targets) || !targets.length) {
    throw new TypeError("Provide unique CSS targets and a finite text scale of at least 1.");
  }
  const fontPx = node => Number.parseFloat(getComputedStyle(node).fontSize);
  const samples = targets.map(selector => {
    if (typeof selector !== "string") throw new TypeError("Expected a CSS selector.");
    const matches = document.querySelectorAll(selector);
    const node = matches[0];
    if (matches.length !== 1 || !document.body.contains(node)) {
      throw new Error("Each target must identify one element in the body.");
    }
    const beforePx = fontPx(node);
    if (!(beforePx > 0 && Number.isFinite(beforePx * scale))) {
      throw new Error("Cannot scale a target without a positive font size.");
    }
    return { selector, node, beforePx };
  });

  if (scale > 1) {
    // Snapshot inherited and relative sizes before changing any parent.
    const nodes = [document.body, ...document.body.querySelectorAll("*")];
    const sizes = nodes.map(fontPx);
    nodes.forEach((node, i) => {
      if (node.style && sizes[i] > 0) node.style.setProperty("font-size", `${sizes[i] * scale}px`, "important");
    });
  }

  // Read after the application has settled. Return dimensions only, in input order.
  return function read() {
    const root = document.documentElement;
    const width = root.clientWidth;
    const height = root.clientHeight;
    return {
      width, height, scale, pageOverflowX: Math.max(0, root.scrollWidth - width),
      targets: samples.map(({ selector, node, beforePx }) => {
        const matches = document.querySelectorAll(selector);
        if (!matches.length) return { status: "missing" };
        if (matches.length !== 1) return { status: "ambiguous" };
        if (matches[0] !== node) return { status: "replaced" };
        const { left, top, right, bottom } = node.getBoundingClientRect();
        const actualPx = fontPx(node);
        const expectedPx = beforePx * scale;
        const hidden = right <= left || bottom <= top || getComputedStyle(node).visibility !== "visible";
        const matched = Math.abs(actualPx - expectedPx) <= 0.01;
        return {
          status: hidden ? "no-visible-box" : matched ? "measured" : "scale-mismatch",
          beforePx, expectedPx, actualPx,
          rect: { left, top, right, bottom },
          outsideViewport: left < 0 || right > width || top < 0 || bottom > height,
          overflowX: node.clientWidth ? Math.max(0, node.scrollWidth - node.clientWidth) : null,
          overflowY: node.clientHeight ? Math.max(0, node.scrollHeight - node.clientHeight) : null,
        };
      }),
    };
  };
}

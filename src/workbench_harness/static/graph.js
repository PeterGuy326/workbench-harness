import { $, button, h, icon, tool } from "./ui.js";

const width = 202,
  height = 82;
const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const ordinal = (n) => String(n + 1).padStart(2, "0");
export const outgoing = (node) => node.actions || [];

// Breadth first puts the happy path in the first lane and retries next to it.
// Keep invalid and detached nodes visible so a broken connection can be repaired.
export function arrange(recipe) {
  const { steps, start } = recipe;
  const layers = new Map([[start, 0]]),
    positions = new Map(),
    count = new Map();
  for (const [key, depth] of layers) {
    for (const { to } of outgoing(steps[key]))
      if (Object.hasOwn(steps, to) && !layers.has(to)) layers.set(to, depth + 1);
  }
  for (const key of Object.keys(steps)) if (!layers.has(key)) layers.set(key, 0);
  for (const [key, depth] of layers) {
    const lane = count.get(depth) || 0;
    count.set(depth, lane + 1);
    positions.set(key, { x: lane * (width + 131), y: depth * (height + 78) });
  }
  return positions;
}
const center = ({ x, y }) => [x + width / 2, y + height / 2];
export function connection(from, to, { lane = 0, side = 1 } = {}) {
  const [x1, y1] = center(from),
    [x2, y2] = center(to);
  const dx = x2 - x1,
    dy = y2 - y1;
  const sign = lane % 2 ? side : -side;
  // Alternate parallel branches on the two sides, including self loops.
  if (lane && from === to) {
    const x = x1 + (sign * width) / 2,
      span = sign * (100 + Math.floor((lane + 1) / 2) * 172);
    return { path: `M${x} ${y1 + 20}c${span} 69 ${span} -109 0 -40`, x: x + span * 0.75, y: y1 };
  }
  if (from === to) {
    const x = x1 + width / 2,
      y = y1;
    return { path: `M${x} ${y + 17}c98 54 98 -88 0 -34`, x: x + 78, y };
  }
  if (Math.abs(dx) > width + 18 && Math.abs(dy) < height * 3) {
    const dir = Math.sign(dx),
      start = x1 + (dir * width) / 2,
      end = x2 - (dir * width) / 2;
    const k = dir * (17 + lane * 36),
      mid = (start + end) / 2;
    return {
      path: `M${start} ${y1 + k} C${mid + dir * 20} ${y1 + k} ${mid - dir * 20} ${y2 + k} ${end} ${y2 + k}`,
      x: mid,
      y: (y1 + y2) / 2 + k,
    };
  }
  if (dy < -height * 1.3 || lane) {
    const dir = lane ? sign : side;
    const border = dir > 0 ? Math.max(x1, x2) : Math.min(x1, x2);
    const x = border + dir * (width / 2 + 75 + Math.max(0, lane - 2) * 135);
    const a = x1 + (dir * width) / 2,
      b = x2 + (dir * width) / 2,
      corner = dir * 19;
    const yStep = (dy > 0 ? 1 : -1) * Math.min(19, Math.abs(dy) / 2);
    return {
      path: `M${a} ${y1} H${x - corner} Q${x} ${y1} ${x} ${y1 + yStep} V${y2 - yStep} Q${x} ${y2} ${x - corner} ${y2} H${b}`,
      x,
      y: (y1 + y2) / 2,
    };
  }
  const dir = dy >= 0 ? 1 : -1,
    a = y1 + (dir * height) / 2,
    b = y2 - (dir * height) / 2,
    mid = (a + b) / 2;
  return { path: `M${x1} ${a} C${x1} ${mid} ${x2} ${mid} ${x2} ${b}`, x: (x1 + x2) / 2, y: mid };
}
export function pathsFor(positions, edges) {
  const result = [],
    used = new Map();
  for (const { from, to } of edges) {
    const a = positions.get(from),
      b = positions.get(to);
    const key = from + "→" + to,
      lane = used.get(key) || 0;
    used.set(key, lane + 1);
    // Put a returning arrow on the free side of a fork.
    const occupied = [...positions.values()].some(
      (p) => p.x > a.x + width && p.y >= Math.min(a.y, b.y) && p.y <= Math.max(a.y, b.y),
    );
    const reverse = edges.some((edge) => edge.from === to && edge.to === from);
    const side = (occupied ? -1 : 1) * (lane && reverse && b.y > a.y ? -1 : 1);
    result.push(connection(a, b, { lane, side }));
  }
  return result;
}
function svg(tag, props) {
  const el = document.createElementNS("http://www.w3.org/2000/svg", tag);
  for (const [k, v] of Object.entries(props)) el.setAttribute(k, v);
  return el;
}
const pixel = (v) => v + "px";
const layouts = new Map();

// Store geometry only. Definitions stay in the shared case library.
const layoutKey = (id) => "workbench.layout." + id;
function loadLayout(id) {
  try {
    const value = JSON.parse(localStorage.getItem(layoutKey(id)) || "null");
    if (!Array.isArray(value) || value.length > 24) return;
    const coords = new Map(value);
    if (
      [...coords.values()].every((p) =>
        [p.x, p.y].every((n) => Number.isFinite(n) && Math.abs(n) < 100000),
      )
    )
      return coords;
  } catch {
    /* The automatic layout works without browser storage. */
  }
}

export function board(id, pick, insert) {
  const counter = h("span", "canvas-count");
  const fitButton = tool("适合窗口", "fit", fit);
  const scaleButton = button("", fit, "canvas-scale");
  scaleButton.title = "适合窗口";
  const controls = h(
    "div",
    "board-tools",
    tool("缩小", "minus", () => zoom(0.83)),
    scaleButton,
    tool("放大", "plus", () => zoom(1.2)),
    fitButton,
    tool("重新排列", "layout", () => {
      positions = arrange(data);
      layouts.set(id, positions);
      place();
      fit();
    }),
  );
  const outline = h("div", { "aria-label": "流程步骤列表", class: "outline" });
  const toggle = button("", () => viewMode(!viewport.hidden), "bare view-mode");
  const lines = svg("svg", { class: "wires", width: 1, height: 1, "aria-hidden": "true" });
  const defs = svg("defs", {});
  for (const [id, color] of [
    ["out", "var(--entry)"],
    ["in", "var(--branch)"],
    ["base", "var(--wire)"],
  ]) {
    const arrow = svg("marker", {
      id: "arrow-" + id,
      viewBox: "0 0 12 12",
      refX: 14,
      refY: 6,
      markerWidth: 12,
      markerHeight: 12,
      markerUnits: "userSpaceOnUse",
      orient: "auto",
    });
    arrow.append(
      svg("path", {
        d: "M1 1L10 6 1 11",
        stroke: color,
        fill: "none",
        "stroke-width": 2,
        "stroke-linejoin": "round",
      }),
    );
    defs.append(arrow);
  }
  const scene = h("div", "scene", lines);
  const viewport = h(
    "div",
    {
      class: "viewport",
      tabindex: "0",
      "aria-label": "流程画布。拖动节点或空白区域，使用方向键移动已聚焦的节点。",
    },
    scene,
  );
  const el = h(
    "section",
    "flow-board",
    h("div", "board-heading", icon("canvas", 17), h("b", "", "流程画布"), counter, controls, toggle),
    viewport,
    outline,
    h(
      "div",
      "board-foot",
      h("span", "", icon("move", 14), "拖动节点或画布"),
      h("span", "", icon("plus", 14), "点击连线插入步骤"),
    ),
  );
  let positions,
    data,
    scale = 1,
    left = 0,
    top = 0,
    drag = null,
    moved = false;
  const nodes = new Map(),
    edges = [];
  function viewMode(list) {
    outline.hidden = !list;
    viewport.hidden = list;
    controls.hidden = list;
    $(".board-foot", el).hidden = list;
    toggle.replaceChildren(icon(list ? "canvas" : "layout", 15), list ? "画布" : "列表");
    toggle.setAttribute("aria-label", list ? "显示画布" : "显示步骤列表");
    if (!list) fit();
  }
  viewMode(matchMedia("(max-width:600px)").matches);
  function buildList() {
    outline.replaceChildren();
    for (const [i, key] of [...positions.keys()].entries()) {
      const step = data.steps[key];
      const row = h(
        "div",
        { "data-step": key, class: "outline-step" },
        button(
          [h("span", "outline-number", ordinal(i)), h("strong", ""), h("small", ""), icon("next", 16)],
          () => pick(key),
          "outline-pick",
        ),
      );
      for (const [index, edge] of outgoing(step).entries()) {
        row.append(
          h(
            "div",
            "outline-edge",
            button([h("span", ""), icon("right", 13), h("span", "")], () => pick(edge.to), "outline-to"),
            tool("在此插入步骤 " + (index + 1), "plus", () => insert(key, index)),
          ),
        );
      }
      outline.append(row);
    }
  }
  function refreshList() {
    for (const row of outline.children) {
      const step = data.steps[row.dataset.step];
      $("strong", row).textContent = step.title || "未命名节点";
      $("small", row).textContent = outgoing(step).length
        ? (step.edit?.length || 0) + " 个输入"
        : "结束";
      row.querySelectorAll(".outline-to").forEach((item, i) => {
        const a = step.actions[i];
        item.firstChild.textContent = a.label || "未命名操作";
        item.lastChild.textContent = data.steps[a.to].title || "未命名节点";
      });
    }
  }
  function transform() {
    scene.style.transform = `translate(${left}px,${top}px) scale(${scale})`;
    viewport.style.backgroundPosition = `${left}px ${top}px`;
    scaleButton.textContent = Math.round(scale * 100) + "%";
  }
  function zoom(factor, x = viewport.clientWidth / 2, y = viewport.clientHeight / 2) {
    const next = clamp(scale * factor, 0.12, 2);
    left = x - ((x - left) * next) / scale;
    top = y - ((y - top) * next) / scale;
    scale = next;
    transform();
  }
  function fit() {
    if (viewport.hidden || !viewport.isConnected || !positions?.size) return;
    const xs = [],
      ys = [];
    for (const { x, y } of positions.values()) {
      xs.push(x, x + width);
      ys.push(y, y + height);
    }
    for (const { geometry: g } of edges)
      if (g) {
        xs.push(g.x - 65, g.x + 65);
        ys.push(g.y - 16, g.y + 16);
      }
    const leftmost = Math.min(...xs),
      highest = Math.min(...ys);
    const w = Math.max(...xs) - leftmost,
      h = Math.max(...ys) - highest;
    const { clientWidth: vw, clientHeight: vh } = viewport;
    scale = clamp(Math.min((vw - 40) / w, (vh - 50) / h), 0.12, 1.16);
    left = (vw - w * scale) / 2 - leftmost * scale;
    top = (vh - h * scale) / 2 - highest * scale;
    transform();
  }
  function place() {
    for (const [key, el] of nodes) {
      const p = positions.get(key);
      el.style.transform = `translate(${p.x}px,${p.y}px)`;
    }
    const routes = pathsFor(positions, edges);
    for (const [i, edge] of edges.entries()) {
      const g = routes[i];
      edge.geometry = g;
      edge.line.setAttribute("d", g.path);
      edge.btn.style.left = pixel(g.x);
      edge.btn.style.top = pixel(g.y);
    }
  }
  function select(key, centerInView = false) {
    for (const row of outline.children) {
      const current = row.dataset.step === key;
      $(".outline-pick", row).setAttribute("aria-pressed", String(current));
      if (current && !outline.hidden) {
        const y = row.getBoundingClientRect().y - outline.getBoundingClientRect().y;
        if (y < 0 || y + row.offsetHeight > outline.clientHeight) outline.scrollTop += y - 10;
      }
    }
    for (const [k, n] of nodes) n.setAttribute("aria-pressed", String(k === key));
    for (const { from, to, line, btn } of edges) {
      const state = from === key ? "out" : to === key ? "in" : "";
      line.setAttribute("class", state);
      line.setAttribute("marker-end", "url(#arrow-" + (state || "base") + ")");
      btn.dataset.line = state;
    }
    if (centerInView && !viewport.hidden) {
      const [x, y] = center(positions.get(key)),
        vw = viewport.clientWidth,
        vh = viewport.clientHeight;
      if (scale < 0.62) zoom(0.85 / scale);
      const padX = (width * scale) / 2 + 10,
        padY = (height * scale) / 2 + 10;
      left = clamp(left + x * scale, padX, vw - padX) - x * scale;
      top = clamp(top + y * scale, padY, vh - padY) - y * scale;
      transform();
    }
  }
  function refresh(recipe) {
    data = recipe;
    refreshList();
    for (const [key, n] of nodes) {
      const stage = data.steps[key];
      n.querySelector("strong").textContent = stage.title || "未命名节点";
      n.title = stage.title;
      n.querySelector("small").textContent = !outgoing(stage).length
        ? "流程结束"
        : [(stage.edit?.length || 0) + " 个输入", outgoing(stage).length + " 个操作"].join("  ·  ");
    }
    for (const { from, index, btn } of edges) {
      const label = data.steps[from].actions[index].label || "未命名操作";
      btn.querySelector("span").textContent = label;
      btn.title = "在「" + label + "」后插入步骤";
      btn.setAttribute("aria-label", btn.title);
    }
  }
  function show(recipe, key, rearrange = false) {
    data = recipe;
    const keys = Object.keys(data.steps);
    const prior = layouts.get(id) ?? loadLayout(id);
    positions =
      !rearrange && prior?.size === keys.length && keys.every((k) => prior.has(k))
        ? prior
        : arrange(data);
    layouts.set(id, positions);
    nodes.clear();
    edges.length = 0;
    lines.replaceChildren(defs);
    scene.replaceChildren(lines);
    for (const [i, k] of [...positions.keys()].entries()) {
      const step = data.steps[k],
        actions = outgoing(step);
      const kind =
        k === data.start
          ? "start"
          : !actions.length
            ? "end"
            : actions.length > 1
              ? "split"
              : actions[0].tool === "verify"
                ? "check"
                : "step";
      const glyph = {
        start: data.icon || "pen",
        split: "branch",
        end: "ok",
        step: "pen",
        check: "search",
      }[kind];
      const n = h(
        "button",
        {
          type: "button",
          class: "flow-node",
          "data-id": k,
          "data-kind": kind,
          onclick: (e) => {
            if (!moved || !e.detail) pick(k);
          },
          onkeydown: (e) => {
            const delta = {
              ArrowLeft: [-1, 0],
              ArrowRight: [1, 0],
              ArrowDown: [0, 1],
              ArrowUp: [0, -1],
            }[e.key];
            if (!delta) return;
            e.preventDefault();
            const point = positions.get(k),
              speed = e.shiftKey ? 24 : 8;
            point.x += delta[0] * speed;
            point.y += delta[1] * speed;
            place();
          },
          onfocus: () => {
            viewport.scrollTop = 0;
            viewport.scrollLeft = 0;
          },
        },
        h("i", "node-icon", icon(glyph, 20)),
        h("span", "node-data", h("strong", ""), h("small", "")),
        h("b", "node-index", ordinal(i)),
        k !== data.start && h("i", "tip entry"),
        actions.length > 0 && h("i", "tip exit"),
      );
      n.style.width = pixel(width);
      n.style.height = pixel(height);
      nodes.set(k, n);
      actions.forEach(({ to }, index) => {
        if (!positions.has(to)) return;
        const line = svg("path", {});
        const btn = button(
          [h("span", ""), icon("plus", 13)],
          (e) => {
            if (!moved || !e.detail) insert(k, index);
          },
          "edge-label",
        );
        lines.append(line);
        scene.append(btn);
        edges.push({ line, btn, from: k, to, index });
      });
      scene.append(n);
    }
    counter.textContent = nodes.size + " 个节点";
    buildList();
    refresh(data);
    place();
    select(key);
    fit();
  }
  viewport.addEventListener("pointerdown", (e) => {
    moved = false;
    if (e.button !== 0 || e.target.closest(".edge-label") || !e.isPrimary) return;
    const node = e.target.closest(".flow-node"),
      key = node?.dataset.id;
    const start = key ? positions.get(key) : { x: left, y: top };
    drag = {
      pointer: e.pointerId,
      key,
      x: e.clientX,
      y: e.clientY,
      start: { ...start },
      target: node || viewport,
    };
    drag.target.setPointerCapture(e.pointerId);
  });
  viewport.addEventListener("pointermove", (e) => {
    if (!drag || drag.pointer !== e.pointerId) return;
    const dx = e.clientX - drag.x,
      dy = e.clientY - drag.y;
    if (!moved && Math.hypot(dx, dy) < 4) return;
    moved = true;
    viewport.classList.add("moving");
    const { key, start } = drag;
    if (key) {
      positions.set(key, { x: start.x + dx / scale, y: start.y + dy / scale });
      place();
    } else {
      left = start.x + dx;
      top = start.y + dy;
      transform();
    }
  });
  function release(e) {
    if (drag?.pointer !== e.pointerId) return;
    drag = null;
    viewport.classList.remove("moving");
  }
  for (const type of ["pointerup", "lostpointercapture", "pointercancel"])
    viewport.addEventListener(type, release);
  viewport.addEventListener(
    "wheel",
    (e) => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const box = viewport.getBoundingClientRect();
      zoom(e.deltaY > 0 ? 0.91 : 1.1, e.clientX - box.left, e.clientY - box.top);
    },
    { passive: false },
  );
  viewport.addEventListener("keydown", (e) => {
    if (e.key === "0") fit();
    if (e.key === "+" || e.key === "=") zoom(1.2);
    if (e.key === "-") zoom(0.83);
  });
  const observer = new ResizeObserver(fit);
  observer.observe(viewport);
  function remember(key) {
    layouts.set(key, structuredClone(positions));
    if (key !== id) layouts.delete(id);
    try {
      localStorage.setItem(layoutKey(key), JSON.stringify([...positions]));
    } catch {
      /* Disabled browser storage only affects the local arrangement. */
    }
  }
  return {
    el,
    show,
    refresh,
    select,
    remember,
    reset: () => layouts.delete(id),
    dispose: () => observer.disconnect(),
  };
}

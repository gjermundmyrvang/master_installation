import {
  Application,
  Container,
  Graphics,
  Text,
  TextStyle,
} from "/vendor/pixi/pixi.mjs";

const connectionStatus = document.querySelector("#connection-status");
const controllerCount = document.querySelector("#controller-count");
const cursorLayer = document.querySelector("#cursor-layer");
const qrCodeImage = document.querySelector("#controller-qr-code");
const pixiContainer = document.querySelector("#pixi-container");

const cursorElements = new Map();
const forestNodes = new Map();
const requestedCaptures = new Map();
const latestCursors = new Map();
const smoothedCursors = new Map();

const ROOT_NODE_COLOR = "#ff6b00";
const REPLY_NODE_COLOR = "#ffd23f";

const CAPTURE_DISTANCE = 48;
const ROOT_MARGIN = 200;
const REPLY_DISTANCE = 140;

const IDLE_RADIUS = 7;
const IDLE_SPEED = 0.0012;

const CURSOR_ATTRACTION_DISTANCE = 180;
const CURSOR_ATTRACTION_STRENGTH = 22;

const MOTION_SMOOTHING = 0.06;

const NODE_SEPARATION = 24;
const MAX_REPULSION_OFFSET = 45;

const NODE_GROWTH_DURATION_MS = 350;
const NODE_START_SCALE = 0.2;

const VIEWPORT_NODE_MARGIN = 18;

const ROOT_PREVIEW_MAX_LENGTH = 55;

const ROOT_LABEL_GAP = 14;
const ROOT_LABEL_PADDING_X = 10;
const ROOT_LABEL_PADDING_Y = 7;
const ROOT_LABEL_MAX_WIDTH = 220;
const ROOT_LABEL_FONT_SIZE = 14;

const CURSOR_SMOOTHING = 0.2;

let collisionElapsed = 0;
let labelElapsed = 0;

const COLLISION_UPDATE_INTERVAL = 1 / 20;
const LABEL_UPDATE_INTERVAL = 1 / 10;

const socket = io();

const pixiApp = new Application();

await pixiApp.init({
  resizeTo: window,
  background: "#f5f5f5",
  antialias: true,
});

pixiContainer.append(pixiApp.canvas);

const edgeLayer = new Container();
const forestLayer = new Container();
const legendLayer = new Container();
const labelLayer = new Container();

pixiApp.stage.addChild(legendLayer);
pixiApp.stage.addChild(edgeLayer);
pixiApp.stage.addChild(forestLayer);
pixiApp.stage.addChild(labelLayer);

renderLegend();

pixiApp.ticker.add((ticker) => {
  updateSmoothedCursors(ticker.deltaTime);
  positionCursors();
  animateForestNodes(ticker.deltaTime);
});

loadInstallationDetails();
loadForest();

socket.on("connect", () => {
  connectionStatus.textContent = "Connected";
  socket.emit("display:register");
});

socket.on("disconnect", () => {
  connectionStatus.textContent = "Disconnected";
});

socket.on("controller-state", ({ active, maximum }) => {
  controllerCount.textContent = `${active} / ${maximum}`;
});

socket.on("cursor:move", (cursor) => {
  targetCursor = {
    x: cursor.x,
    y: cursor.y,
  };
});

socket.on("cursors:update", (cursors) => {
  latestCursors.clear();

  for (const cursor of cursors) {
    latestCursors.set(cursor.id, cursor);
  }

  renderCursors(cursors);
  updateNodeCaptures(cursors);
});

socket.on("forest:node-created", (node) => {
  addForestNode(node, { animateIn: true });
  layoutForestNodes();
});

window.addEventListener("resize", () => {
  layoutForestNodes();
});

async function loadInstallationDetails() {
  try {
    const response = await fetch("/api/installation");

    if (!response.ok) {
      throw new Error("Could not load QR code.");
    }

    const installation = await response.json();

    qrCodeImage.src = installation.qrCode;
  } catch (error) {
    console.error(error);
    qrCodeImage.alt = "QR code could not be loaded";
  }
}

async function loadForest() {
  try {
    const response = await fetch("/api/forest");

    if (!response.ok) {
      throw new Error("Could not load forest data.");
    }

    const forest = await response.json();

    for (const node of forest.nodes) {
      addForestNode(node);
    }

    layoutForestNodes();
  } catch (error) {
    console.error("Could not load forest:", error);
  }
}

function addForestNode(node, { animateIn = false } = {}) {
  if (forestNodes.has(node.id)) {
    return;
  }

  const nodeView = createNodeView(node, { animateIn });

  forestNodes.set(node.id, nodeView);
  forestLayer.addChild(nodeView.container);
}

function createNodeView(node, { animateIn = false } = {}) {
  const container = new Container();
  const isRoot = node.parentId === null;
  const radius = isRoot ? 32 : 21;

  const circle = new Graphics()
    .circle(0, 0, radius)
    .fill({ color: isRoot ? ROOT_NODE_COLOR : REPLY_NODE_COLOR })
    .stroke({ color: "#111111", width: 2 });

  container.addChild(circle);

  let previewLabel = null;

  if (isRoot) {
    previewLabel = createRootPreviewLabel(node);
    labelLayer.addChild(previewLabel.container);
  }

  if (animateIn) {
    container.scale.set(NODE_START_SCALE);
    container.alpha = 0;
  }

  return {
    node,
    container,
    circle,
    previewLabel,
    radius,
    baseX: 0,
    baseY: 0,
    phase: stableNumberFromId(node.id) * Math.PI * 2,
    growthStartedAt: animateIn ? performance.now() : null,
  };
}

function createRootPreviewLabel(node) {
  const container = new Container();
  const background = new Graphics();

  const text = new Text({
    text: getRootPreview(node.text),
    style: new TextStyle({
      fill: "#1d1d1d",
      fontFamily: "Fraunces, Georgia, sans-serif",
      fontSize: ROOT_LABEL_FONT_SIZE,
      fontWeight: "600",
      wordWrap: true,
      wordWrapWidth: ROOT_LABEL_MAX_WIDTH - ROOT_LABEL_PADDING_X * 2,
      breakWords: true,
      lineHeight: 18,
    }),
  });

  text.x = ROOT_LABEL_PADDING_X;
  text.y = ROOT_LABEL_PADDING_Y;

  const width = Math.min(
    ROOT_LABEL_MAX_WIDTH,
    text.width + ROOT_LABEL_PADDING_X * 2,
  );

  const height = text.height + ROOT_LABEL_PADDING_Y * 2;

  background
    .rect(0, 0, width, height, 10)
    .fill({ color: 0xffffff, alpha: 0.94 })
    .stroke({ color: "#111111", alpha: 0.45, width: 1.5 });

  container.addChild(background);
  container.addChild(text);

  // It must never capture or block visitor interaction.
  container.eventMode = "none";

  return {
    container,
    width,
    height,
  };
}

function layoutForestNodes() {
  const { width, height } = pixiApp.screen;

  if (width === 0 || height === 0 || forestNodes.size === 0) {
    return;
  }

  const roots = [...forestNodes.values()].filter(
    (nodeView) => nodeView.node.parentId === null,
  );

  const childrenByParentId = createChildrenMap();

  const rootPositions = getRootPositions(roots, width, height);

  for (const rootView of roots) {
    const rootPosition = rootPositions.get(rootView.node.id);

    setNodeBasePosition(rootView, rootPosition.x, rootPosition.y);

    layoutChildren(
      rootView,
      childrenByParentId,
      1,
      stableAngleFromId(rootView.node.id),
    );
  }

  renderEdges();
}

function createChildrenMap() {
  const childrenByParentId = new Map();

  for (const nodeView of forestNodes.values()) {
    const parentId = nodeView.node.parentId;

    if (parentId === null) {
      continue;
    }

    const children = childrenByParentId.get(parentId) ?? [];

    children.push(nodeView);
    childrenByParentId.set(parentId, children);
  }

  for (const children of childrenByParentId.values()) {
    children.sort((first, second) =>
      first.node.createdAt.localeCompare(second.node.createdAt),
    );
  }

  return childrenByParentId;
}

function getRootPositions(roots, width, height) {
  const positions = new Map();

  if (roots.length === 0) {
    return positions;
  }

  if (roots.length === 1) {
    positions.set(roots[0].node.id, {
      x: width / 2,
      y: height / 2,
    });

    return positions;
  }

  const availableWidth = Math.max(width - ROOT_MARGIN * 2, 1);
  const availableHeight = Math.max(height - ROOT_MARGIN * 2, 1);

  // A roughly square grid, adjusted for the projector aspect ratio.
  const columns = Math.ceil(
    Math.sqrt(roots.length * (availableWidth / availableHeight)),
  );

  const rows = Math.ceil(roots.length / columns);

  const cellWidth = availableWidth / columns;
  const cellHeight = availableHeight / rows;

  for (let index = 0; index < roots.length; index += 1) {
    const column = index % columns;
    const row = Math.floor(index / columns);

    positions.set(roots[index].node.id, {
      x: ROOT_MARGIN + cellWidth * (column + 0.5),
      y: ROOT_MARGIN + cellHeight * (row + 0.5),
    });
  }

  return positions;
}

function layoutChildren(parentView, childrenByParentId, depth, inheritedAngle) {
  const children = childrenByParentId.get(parentView.node.id) ?? [];

  if (children.length === 0) {
    return;
  }

  const distance = getReplyDistance(depth);

  const totalAngle = getChildSpread(children.length);
  const startAngle = inheritedAngle - totalAngle / 2;

  for (let index = 0; index < children.length; index += 1) {
    const childView = children[index];

    const angle = getChildAngle(
      startAngle,
      totalAngle,
      index,
      children.length,
      inheritedAngle,
    );

    const x = parentView.baseX + Math.cos(angle) * distance;
    const y = parentView.baseY + Math.sin(angle) * distance;

    setNodeBasePosition(childView, x, y);

    layoutChildren(childView, childrenByParentId, depth + 1, angle);
  }
}

function getReplyDistance(depth) {
  const distance = REPLY_DISTANCE - (depth - 1) * 10;

  return Math.max(distance, 75);
}

function setNodeBasePosition(nodeView, x, y) {
  nodeView.baseX = x;
  nodeView.baseY = y;

  // Place new nodes correctly immediately. Subsequent motion is handled
  // by the Pixi ticker.
  if (!nodeView.hasPosition) {
    nodeView.container.x = x;
    nodeView.container.y = y;
    nodeView.hasPosition = true;
  }
}

function getChildSpread(numberOfChildren) {
  if (numberOfChildren === 1) {
    return 0;
  }

  if (numberOfChildren === 2) {
    return Math.PI * 0.65;
  }

  if (numberOfChildren <= 4) {
    return Math.PI * 1.1;
  }

  return Math.PI * 1.65;
}

function getChildAngle(
  startAngle,
  totalAngle,
  index,
  numberOfChildren,
  inheritedAngle,
) {
  if (numberOfChildren === 1) {
    // Continue outward from the parent instead of changing direction.
    return inheritedAngle;
  }

  const fraction = index / (numberOfChildren - 1);

  return startAngle + totalAngle * fraction;
}

function stableAngleFromId(id) {
  let hash = 0;

  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) >>> 0;
  }

  return (hash / 2 ** 32) * Math.PI * 2;
}

function stableNumberFromId(id) {
  let hash = 0;

  for (let index = 0; index < id.length; index += 1) {
    hash = (hash * 31 + id.charCodeAt(index)) >>> 0;
  }

  return hash / 2 ** 32;
}

function updateNodeCaptures(cursors) {
  for (const cursor of cursors) {
    const desiredNodeId = findCapturedNodeId(cursor);

    if (requestedCaptures.get(cursor.id) === desiredNodeId) {
      continue;
    }

    requestedCaptures.set(cursor.id, desiredNodeId);

    socket.emit("cursor:capture", {
      controllerId: cursor.id,
      nodeId: desiredNodeId,
    });
  }
}

function findCapturedNodeId(cursor) {
  const cursorX = cursor.x * pixiApp.screen.width;
  const cursorY = cursor.y * pixiApp.screen.height;

  let closestNode = null;
  let closestDistance = Infinity;

  for (const nodeView of forestNodes.values()) {
    const distance = Math.hypot(
      cursorX - nodeView.container.x,
      cursorY - nodeView.container.y,
    );

    const captureRange = nodeView.radius + CAPTURE_DISTANCE;

    if (distance <= captureRange && distance < closestDistance) {
      closestNode = nodeView;
      closestDistance = distance;
    }
  }

  return closestNode?.node.id ?? null;
}

function renderCursors(cursors) {
  const activeCursorIds = new Set(cursors.map((cursor) => cursor.id));

  for (const [cursorId, element] of cursorElements) {
    if (!activeCursorIds.has(cursorId)) {
      element.remove();
      cursorElements.delete(cursorId);
    }
  }

  for (const cursor of cursors) {
    let element = cursorElements.get(cursor.id);

    if (!element) {
      element = document.createElement("div");
      element.className = "cursor";
      element.setAttribute("aria-hidden", "true");

      cursorLayer.append(element);
      cursorElements.set(cursor.id, element);
    }

    element.style.backgroundColor = cursor.colour;
    element.classList.toggle(
      "cursor--capturing",
      cursor.capturedNodeId !== null,
    );
    if (!smoothedCursors.has(cursor.id)) {
      smoothedCursors.set(cursor.id, { x: cursor.x, y: cursor.y });
    }
  }
}

function positionCursors() {
  const width = pixiApp.screen.width;
  const height = pixiApp.screen.height;

  for (const [cursorId, element] of cursorElements) {
    const cursor = smoothedCursors.get(cursorId);

    if (!cursor) {
      continue;
    }

    element.style.transform =
      `translate3d(${cursor.x * width}px, ${cursor.y * height}px, 0) ` +
      `translate(-50%, -50%)`;
  }
}

const edgeGraphics = new Graphics();
edgeLayer.addChild(edgeGraphics);

function renderEdges() {
  edgeGraphics.clear();

  for (const nodeView of forestNodes.values()) {
    if (nodeView.node.parentId === null) continue;

    const parentView = forestNodes.get(nodeView.node.parentId);
    if (!parentView) continue;

    edgeGraphics
      .moveTo(parentView.container.x, parentView.container.y)
      .lineTo(nodeView.container.x, nodeView.container.y);
  }

  edgeGraphics.stroke({ color: "#111111", width: 2, alpha: 0.55 });
}

function animateForestNodes(deltaTime) {
  if (forestNodes.size === 0) {
    return;
  }

  const time = performance.now();
  const smoothing = 1 - Math.pow(1 - MOTION_SMOOTHING, deltaTime);

  const repulsionOffsets = getNodeRepulsionOffsets();

  for (const nodeView of forestNodes.values()) {
    animateNodeGrowth(nodeView, time);

    const idleOffset = getIdleOffset(nodeView, time);
    const attractionOffset = getCursorAttractionOffset(nodeView);

    const repulsionOffset = repulsionOffsets.get(nodeView.node.id) ?? {
      x: 0,
      y: 0,
    };

    let targetX =
      nodeView.baseX + idleOffset.x + attractionOffset.x + repulsionOffset.x;

    let targetY =
      nodeView.baseY + idleOffset.y + attractionOffset.y + repulsionOffset.y;

    ({ x: targetX, y: targetY } = keepNodeInsideViewport(
      nodeView,
      targetX,
      targetY,
    ));

    nodeView.container.x += (targetX - nodeView.container.x) * smoothing;
    nodeView.container.y += (targetY - nodeView.container.y) * smoothing;
  }

  resolveNodeCollisions();

  labelElapsed += deltaTime / 60;

  if (labelElapsed >= LABEL_UPDATE_INTERVAL) {
    updateRootPreviewLabels();
    labelElapsed = 0;
  }

  renderEdges();
}

function updateRootPreviewLabels() {
  const nodeViews = [...forestNodes.values()];

  for (const nodeView of nodeViews) {
    if (!nodeView.previewLabel) {
      continue;
    }

    const label = nodeView.previewLabel;

    const position = findAvailableLabelPosition(nodeView, label, nodeViews);

    if (!position) {
      // Better to hide a label briefly than make a reply impossible
      // to see or interact with.
      label.container.visible = false;
      continue;
    }

    label.container.visible = true;
    label.container.x = position.x;
    label.container.y = position.y;
  }
}

function resolveNodeCollisions() {
  const nodeViews = [...forestNodes.values()];

  // A few small passes resolve a cluster smoothly without a heavy
  // physics simulation.
  for (let pass = 0; pass < 3; pass += 1) {
    for (let firstIndex = 0; firstIndex < nodeViews.length; firstIndex += 1) {
      const firstNode = nodeViews[firstIndex];

      for (
        let secondIndex = firstIndex + 1;
        secondIndex < nodeViews.length;
        secondIndex += 1
      ) {
        const secondNode = nodeViews[secondIndex];

        let deltaX = secondNode.container.x - firstNode.container.x;
        let deltaY = secondNode.container.y - firstNode.container.y;

        const minimumDistance =
          firstNode.radius + secondNode.radius + NODE_SEPARATION;

        const distanceSquared = deltaX * deltaX + deltaY * deltaY;

        if (distanceSquared >= minimumDistance * minimumDistance) {
          continue;
        }

        let distance = Math.sqrt(distanceSquared);

        if (distance >= minimumDistance) {
          continue;
        }

        if (distance === 0) {
          const angle = stableAngleFromId(
            `${firstNode.node.id}:${secondNode.node.id}`,
          );

          deltaX = Math.cos(angle);
          deltaY = Math.sin(angle);
          distance = 1;
        }

        const overlap = minimumDistance - distance;
        const directionX = deltaX / distance;
        const directionY = deltaY / distance;

        // Move each node half the required distance away from the other.
        const correction = overlap / 2;

        const firstPosition = keepNodeInsideViewport(
          firstNode,
          firstNode.container.x - directionX * correction,
          firstNode.container.y - directionY * correction,
        );

        const secondPosition = keepNodeInsideViewport(
          secondNode,
          secondNode.container.x + directionX * correction,
          secondNode.container.y + directionY * correction,
        );

        firstNode.container.x = firstPosition.x;
        firstNode.container.y = firstPosition.y;

        secondNode.container.x = secondPosition.x;
        secondNode.container.y = secondPosition.y;
      }
    }
  }
}

function keepNodeInsideViewport(nodeView, x, y) {
  const minimumX = nodeView.radius + VIEWPORT_NODE_MARGIN;
  const maximumX =
    pixiApp.screen.width - nodeView.radius - VIEWPORT_NODE_MARGIN;

  const minimumY = nodeView.radius + VIEWPORT_NODE_MARGIN;
  const maximumY =
    pixiApp.screen.height - nodeView.radius - VIEWPORT_NODE_MARGIN;

  return {
    x: Math.min(Math.max(x, minimumX), maximumX),
    y: Math.min(Math.max(y, minimumY), maximumY),
  };
}

function animateNodeGrowth(nodeView, time) {
  if (nodeView.growthStartedAt === null) {
    return;
  }

  const progress = Math.min(
    (time - nodeView.growthStartedAt) / NODE_GROWTH_DURATION_MS,
    1,
  );

  // Ease out: fast at first, then gently settles at full size.
  const easedProgress = 1 - (1 - progress) ** 3;

  const scale = NODE_START_SCALE + (1 - NODE_START_SCALE) * easedProgress;

  nodeView.container.scale.set(scale);
  nodeView.container.alpha = easedProgress;

  if (progress === 1) {
    nodeView.container.scale.set(1);
    nodeView.container.alpha = 1;
    nodeView.growthStartedAt = null;
  }
}

function getIdleOffset(nodeView, time) {
  const horizontal = Math.sin(time * IDLE_SPEED + nodeView.phase);

  const vertical = Math.cos(time * IDLE_SPEED * 0.83 + nodeView.phase);

  return {
    x: horizontal * IDLE_RADIUS,
    y: vertical * IDLE_RADIUS,
  };
}

function getCursorAttractionOffset(nodeView) {
  let closestCursorDistance = Infinity;
  let closestCursor = null;

  for (const cursor of smoothedCursors.values()) {
    const cursorX = cursor.x * pixiApp.screen.width;
    const cursorY = cursor.y * pixiApp.screen.height;

    const distance = Math.hypot(
      cursorX - nodeView.container.x,
      cursorY - nodeView.container.y,
    );

    if (distance < closestCursorDistance) {
      closestCursorDistance = distance;
      closestCursor = { x: cursorX, y: cursorY };
    }
  }

  if (
    !closestCursor ||
    closestCursorDistance > CURSOR_ATTRACTION_DISTANCE ||
    closestCursorDistance === 0
  ) {
    return { x: 0, y: 0 };
  }

  const pullAmount = 1 - closestCursorDistance / CURSOR_ATTRACTION_DISTANCE;

  const directionX =
    (closestCursor.x - nodeView.container.x) / closestCursorDistance;

  const directionY =
    (closestCursor.y - nodeView.container.y) / closestCursorDistance;

  return {
    x: directionX * pullAmount * CURSOR_ATTRACTION_STRENGTH,
    y: directionY * pullAmount * CURSOR_ATTRACTION_STRENGTH,
  };
}

function getNodeRepulsionOffsets() {
  const nodeViews = [...forestNodes.values()];
  const offsets = new Map(
    nodeViews.map((nodeView) => [nodeView.node.id, { x: 0, y: 0 }]),
  );

  for (let firstIndex = 0; firstIndex < nodeViews.length; firstIndex += 1) {
    const firstNode = nodeViews[firstIndex];

    for (
      let secondIndex = firstIndex + 1;
      secondIndex < nodeViews.length;
      secondIndex += 1
    ) {
      const secondNode = nodeViews[secondIndex];

      let deltaX = secondNode.container.x - firstNode.container.x;
      let deltaY = secondNode.container.y - firstNode.container.y;
      let distance = Math.hypot(deltaX, deltaY);

      const minimumDistance =
        firstNode.radius + secondNode.radius + NODE_SEPARATION;

      if (distance >= minimumDistance) {
        continue;
      }

      // Two nodes at precisely the same point have no usable direction.
      // Use a stable direction so they separate consistently after refresh.
      if (distance === 0) {
        const angle = stableAngleFromId(
          `${firstNode.node.id}:${secondNode.node.id}`,
        );

        deltaX = Math.cos(angle);
        deltaY = Math.sin(angle);
        distance = 1;
      }

      const overlap = minimumDistance - distance;
      const directionX = deltaX / distance;
      const directionY = deltaY / distance;

      // Divide correction evenly: each node moves away from the other.
      const correction = overlap / 2;

      const firstOffset = offsets.get(firstNode.node.id);
      const secondOffset = offsets.get(secondNode.node.id);

      firstOffset.x -= directionX * correction;
      firstOffset.y -= directionY * correction;

      secondOffset.x += directionX * correction;
      secondOffset.y += directionY * correction;
    }
  }

  // Prevent a dense cluster from being pushed excessively far from its tree.
  for (const offset of offsets.values()) {
    const length = Math.hypot(offset.x, offset.y);

    if (length > MAX_REPULSION_OFFSET) {
      const scale = MAX_REPULSION_OFFSET / length;

      offset.x *= scale;
      offset.y *= scale;
    }
  }

  return offsets;
}

function getRootPreview(text) {
  const normalizedText = String(text ?? "")
    .trim()
    .replace(/\s+/g, " ");

  if (normalizedText.length <= ROOT_PREVIEW_MAX_LENGTH) {
    return normalizedText;
  }

  return `${normalizedText.slice(0, ROOT_PREVIEW_MAX_LENGTH - 1)}…`;
}

function renderLegend() {
  legendLayer.removeChildren();

  const padding = 18;
  const panelWidth = 400;
  const panelHeight = 130;

  const panel = new Graphics();

  panel.rect(0, 0, panelWidth, panelHeight, 12);
  panel.fill({
    color: 0xffffff,
    alpha: 0.3,
  });

  panel.stroke({
    color: 0x222222,
    alpha: 0.18,
    width: 1,
  });

  legendLayer.addChild(panel);

  const title = new Text({
    text: "Explore or join discussion",
    style: new TextStyle({
      fill: "#1d1d1d",
      fontFamily: "Fraunces, Georgia, sans-serif",
      fontSize: 16,
      fontWeight: "700",
    }),
  });

  title.x = padding;
  title.y = padding;

  legendLayer.addChild(title);

  addLegendItem({
    y: 50,
    color: ROOT_NODE_COLOR,
    radius: 12,
    label: "A larger node represents a question related to the topic",
  });

  addLegendItem({
    y: 82,
    color: REPLY_NODE_COLOR,
    radius: 8,
    label: "A smaller node is a reply",
  });

  const instruction = new Text({
    text: "Move your cursor close to a node to explore it.",
    style: new TextStyle({
      fill: "#4a4a4a",
      fontFamily: "Fraunces, Georgia, sans-serif",
      fontSize: 12,
    }),
  });

  instruction.x = padding;
  instruction.y = 108;

  legendLayer.addChild(instruction);

  legendLayer.x = 20;
  legendLayer.y = 20;
}

function addLegendItem({ y, color, radius, label }) {
  const marker = new Graphics();

  marker.circle(0, 0, radius);
  marker.fill({ color });
  marker.stroke({ color: "black" });

  marker.x = 32;
  marker.y = y + radius / 2;

  const text = new Text({
    text: label,
    style: new TextStyle({
      fill: "#2d2d2d",
      fontFamily: "Fraunces, Georgia, sans-serif",
      fontSize: 13,
    }),
  });

  text.x = 54;
  text.y = y;

  legendLayer.addChild(marker);
  legendLayer.addChild(text);
}

function findAvailableLabelPosition(rootNode, label, nodeViews) {
  const candidates = [
    {
      x: rootNode.container.x + rootNode.radius + ROOT_LABEL_GAP,
      y: rootNode.container.y - label.height / 2,
    },
    {
      x: rootNode.container.x - rootNode.radius - ROOT_LABEL_GAP - label.width,
      y: rootNode.container.y - label.height / 2,
    },
    {
      x: rootNode.container.x - label.width / 2,
      y: rootNode.container.y - rootNode.radius - ROOT_LABEL_GAP - label.height,
    },
    {
      x: rootNode.container.x - label.width / 2,
      y: rootNode.container.y + rootNode.radius + ROOT_LABEL_GAP,
    },
  ];

  for (const candidate of candidates) {
    const rectangle = {
      x: candidate.x,
      y: candidate.y,
      width: label.width,
      height: label.height,
    };

    if (!isLabelInsideViewport(rectangle)) {
      continue;
    }

    const overlapsAnotherNode = nodeViews.some((otherNode) => {
      if (otherNode.node.id === rootNode.node.id) {
        return false;
      }

      return rectangleOverlapsNode(rectangle, otherNode);
    });

    if (!overlapsAnotherNode) {
      return candidate;
    }
  }

  return null;
}

function isLabelInsideViewport(rectangle) {
  const margin = 12;

  return (
    rectangle.x >= margin &&
    rectangle.y >= margin &&
    rectangle.x + rectangle.width <= pixiApp.screen.width - margin &&
    rectangle.y + rectangle.height <= pixiApp.screen.height - margin
  );
}

function rectangleOverlapsNode(rectangle, nodeView) {
  const closestX = Math.max(
    rectangle.x,
    Math.min(nodeView.container.x, rectangle.x + rectangle.width),
  );

  const closestY = Math.max(
    rectangle.y,
    Math.min(nodeView.container.y, rectangle.y + rectangle.height),
  );

  const deltaX = nodeView.container.x - closestX;
  const deltaY = nodeView.container.y - closestY;

  const protectedRadius = nodeView.radius + 8;

  return deltaX * deltaX + deltaY * deltaY < protectedRadius * protectedRadius;
}

function updateSmoothedCursors(deltaTime) {
  const smoothingAmount = 1 - Math.pow(1 - CURSOR_SMOOTHING, deltaTime);

  // Remove smoothed cursors that no longer exist.
  for (const cursorId of smoothedCursors.keys()) {
    if (!latestCursors.has(cursorId)) {
      smoothedCursors.delete(cursorId);
    }
  }

  for (const [cursorId, targetCursor] of latestCursors.entries()) {
    const smoothedCursor = smoothedCursors.get(cursorId);

    // A newly detected cursor starts at its real position.
    // This avoids it flying in from an old position.
    if (!smoothedCursor) {
      smoothedCursors.set(cursorId, {
        x: targetCursor.x,
        y: targetCursor.y,
      });

      continue;
    }

    smoothedCursor.x += (targetCursor.x - smoothedCursor.x) * smoothingAmount;

    smoothedCursor.y += (targetCursor.y - smoothedCursor.y) * smoothingAmount;
  }
}

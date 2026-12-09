import "dotenv/config";

import express from "express";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Server } from "socket.io";
import QRCode from "qrcode";
import { ForestStore } from "./forest-store.js";
import { validateNodeText } from "./validation.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer);

const port = Number(process.env.PORT ?? 3000);
const publicDirectory = path.resolve(__dirname, "../../public");
const forestStore = new ForestStore(
  path.resolve(__dirname, "../../data/forest.json"),
);

await forestStore.load();

const MAX_CONTROLLERS = 3;
const CONTROLLER_COLOURS = ["#e53935", "#1e88e5", "#43a047"];

const publicBaseUrl = getPublicBaseUrl();
const controllerUrl = new URL("/controller", publicBaseUrl).toString();
const controllerQrCode = await QRCode.toDataURL(controllerUrl, {
  errorCorrectionLevel: "M",
  margin: 1,
  width: 320,
});

let cursorsDirty = false;

setInterval(() => {
  if (!cursorsDirty) return;

  cursorsDirty = false;
  io.to("displays").volatile.emit("cursors:update", getCursorState());
}, 1000 / 40);

const controllers = new Map();
const displaySockets = new Set();

app.use(express.static(publicDirectory));
app.use("/src/client", express.static(path.resolve(__dirname, "../client")));
app.use(
  "/vendor/pixi",
  express.static(path.resolve(__dirname, "../../node_modules/pixi.js/dist")),
);

app.get("/display", (_request, response) => {
  response.sendFile(path.join(publicDirectory, "display.html"));
});

app.get("/controller", (_request, response) => {
  response.sendFile(path.join(publicDirectory, "controller.html"));
});

app.get("/api/health", (_request, response) => {
  response.json({
    status: "ok",
    connectedClients: io.engine.clientsCount,
    activeControllers: controllers.size,
    maximumControllers: MAX_CONTROLLERS,
    timestamp: new Date().toISOString(),
  });
});

app.get("/api/forest", (_request, response) => {
  response.json(forestStore.getForest());
});

app.get("/api/installation", (_request, response) => {
  response.json({
    controllerUrl,
    qrCode: controllerQrCode,
  });
});

io.on("connection", (socket) => {
  console.log(`Client connected: ${socket.id}`);

  broadcastControllerState();
  broadcastCursors();

  socket.on("display:register", () => {
    displaySockets.add(socket.id);
    socket.join("displays");
  });

  socket.on("controller:register", (acknowledge) => {
    const existingController = controllers.get(socket.id);

    if (existingController) {
      acknowledge?.({
        accepted: true,
        colour: existingController.colour,
      });

      return;
    }

    if (controllers.size >= MAX_CONTROLLERS) {
      acknowledge?.({
        accepted: false,
        reason: "full",
      });

      return;
    }

    const colour = getAvailableColour();

    controllers.set(socket.id, {
      colour,
      x: 0.5,
      y: 0.5,
      capturedNodeId: null,
    });

    console.log(`Controller registered: ${socket.id} (${colour})`);

    acknowledge?.({
      accepted: true,
      colour,
    });

    broadcastControllerState();
    broadcastCursors();
  });

  socket.on("controller:move", (movement) => {
    const controller = controllers.get(socket.id);

    if (!controller || !isValidMovement(movement)) {
      return;
    }

    controller.x = clamp(controller.x + movement.dx, 0, 1);
    controller.y = clamp(controller.y + movement.dy, 0, 1);

    cursorsDirty = true;
  });

  socket.on("cursor:capture", (payload) => {
    if (!displaySockets.has(socket.id)) {
      return;
    }

    const controller = controllers.get(payload?.controllerId);

    if (!controller) {
      return;
    }

    const requestedNodeId = payload.nodeId;

    if (requestedNodeId !== null && typeof requestedNodeId !== "string") {
      return;
    }

    if (controller.capturedNodeId === requestedNodeId) {
      return;
    }

    if (requestedNodeId === null) {
      controller.capturedNodeId = null;

      io.to(payload.controllerId).emit("controller:capture", {
        node: null,
      });

      broadcastCursors();
      return;
    }

    const node = forestStore
      .getNodes()
      .find((forestNode) => forestNode.id === requestedNodeId);

    if (!node) {
      return;
    }

    const nodeIsCaptured = [...controllers.entries()].some(
      ([controllerId, otherController]) =>
        controllerId !== payload.controllerId &&
        otherController.capturedNodeId === requestedNodeId,
    );

    if (nodeIsCaptured) {
      return;
    }

    controller.capturedNodeId = requestedNodeId;

    io.to(payload.controllerId).emit("controller:capture", {
      node,
    });

    broadcastCursors();
  });

  socket.on("thread:read", ({ nodeId }) => {
    const selectedNode = forestStore
      .getNodes()
      .find((forestNode) => forestNode.id === nodeId);

    if (!selectedNode) {
      return;
    }

    const allNodes = forestStore.getNodes();

    const rootNode = allNodes.find(
      (forestNode) => forestNode.id === selectedNode.rootId,
    );

    if (!rootNode) {
      console.error(
        `Could not find root node ${selectedNode.rootId} for node ${selectedNode.id}`,
      );

      return;
    }

    const threadNodes = allNodes.filter(
      (forestNode) => forestNode.rootId === selectedNode.rootId,
    );

    socket.emit("thread:read", {
      rootNode,
      nodes: threadNodes,
      selectedNodeId: selectedNode.id,
    });
  });

  socket.on("disconnect", (reason) => {
    displaySockets.delete(socket.id);

    const wasController = controllers.delete(socket.id);

    console.log(`Client disconnected: ${socket.id} (${reason})`);

    if (wasController) {
      console.log(`Controller slot released: ${socket.id}`);
    }

    broadcastControllerState();
    broadcastCursors();
  });

  socket.on("node:create-root", async (payload, acknowledge) => {
    if (!controllers.has(socket.id)) {
      acknowledge?.({
        ok: false,
        error: "Only an accepted controller can create a node.",
      });

      return;
    }

    const validation = validateNodeText(payload?.text);

    if (!validation.ok) {
      acknowledge?.({
        ok: false,
        error: validation.error,
      });

      return;
    }

    try {
      const node = await forestStore.createRootNode(validation.text);

      acknowledge?.({
        ok: true,
        node,
      });

      io.emit("forest:node-created", node);
    } catch (error) {
      console.error("Could not save new root node:", error);

      acknowledge?.({
        ok: false,
        error: "The contribution could not be saved. Please try again.",
      });
    }
  });

  socket.on("node:create-reply", async (payload, acknowledge) => {
    const controller = controllers.get(socket.id);

    if (!controller) {
      acknowledge?.({
        ok: false,
        error: "Only an accepted controller can create a reply.",
      });

      return;
    }

    if (!controller.capturedNodeId) {
      acknowledge?.({
        ok: false,
        error: "Select a thought on the display before replying.",
      });

      return;
    }

    const validation = validateNodeText(payload?.text);

    if (!validation.ok) {
      acknowledge?.({
        ok: false,
        error: validation.error,
      });

      return;
    }

    try {
      const node = await forestStore.createReplyNode(
        controller.capturedNodeId,
        validation.text,
      );

      acknowledge?.({
        ok: true,
        node,
      });

      io.emit("forest:node-created", node);
    } catch (error) {
      console.error("Could not save reply node:", error);

      acknowledge?.({
        ok: false,
        error: "The reply could not be saved. Please try again.",
      });
    }
  });
});

function getPublicBaseUrl() {
  const configuredUrl = process.env.PUBLIC_BASE_URL;

  if (!configuredUrl) {
    console.warn(
      "PUBLIC_BASE_URL is not configured. Falling back to localhost; " +
        "the QR code will not work from phones.",
    );

    return `http://localhost:${port}`;
  }

  let url;

  try {
    url = new URL(configuredUrl);
  } catch {
    throw new Error(
      "PUBLIC_BASE_URL must be a complete URL, for example: " +
        "http://192.168.1.50:3000",
    );
  }

  if (!["http:", "https:"].includes(url.protocol)) {
    throw new Error("PUBLIC_BASE_URL must begin with http:// or https://");
  }

  return url.toString();
}

function getAvailableColour() {
  const usedColours = new Set(
    [...controllers.values()].map((controller) => controller.colour),
  );

  return CONTROLLER_COLOURS.find((colour) => !usedColours.has(colour));
}

function getCursorState() {
  return [...controllers.entries()].map(([id, controller]) => ({
    id,
    colour: controller.colour,
    x: controller.x,
    y: controller.y,
    capturedNodeId: controller.capturedNodeId,
  }));
}

function broadcastControllerState() {
  io.emit("controller-state", {
    active: controllers.size,
    maximum: MAX_CONTROLLERS,
  });
}

function broadcastCursors() {
  io.emit("cursors:update", getCursorState());
}

function isValidMovement(movement) {
  return (
    typeof movement === "object" &&
    movement !== null &&
    Number.isFinite(movement.dx) &&
    Number.isFinite(movement.dy) &&
    Math.abs(movement.dx) <= 0.25 &&
    Math.abs(movement.dy) <= 0.25
  );
}

function clamp(value, minimum, maximum) {
  return Math.min(Math.max(value, minimum), maximum);
}

httpServer.listen(port, "0.0.0.0", () => {
  console.log(`Server running at http://localhost:${port}`);
  console.log(`Projector display: http://localhost:${port}/display`);
  console.log(`Phone controller: ${controllerUrl}`);
});

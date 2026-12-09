const MAX_WORDS = 500;

const overlay = document.querySelector("#notice-overlay");
const checkbox = document.querySelector("#notice-checkbox");
const continueButton = document.querySelector("#notice-continue");
const controllerApp = document.querySelector("#controller-app");

const connectingView = document.querySelector("#controller-connecting");
const readyView = document.querySelector("#controller-ready");
const rootNodeFormView = document.querySelector("#root-node-form-view");
const fullView = document.querySelector("#controller-full");
const errorView = document.querySelector("#controller-error");

const colourPreview = document.querySelector("#controller-colour");
const trackpad = document.querySelector("#trackpad");

const startRootNodeButton = document.querySelector("#start-root-node");
const cancelRootNodeButton = document.querySelector("#cancel-root-node");
const rootNodeForm = document.querySelector("#root-node-form");
const rootNodeText = document.querySelector("#root-node-text");
const wordCount = document.querySelector("#word-count");
const formError = document.querySelector("#form-error");
const submitRootNodeButton = document.querySelector("#submit-root-node");

const captureStatus = document.querySelector("#capture-status");

const startReplyNodeButton = document.querySelector("#start-reply-node");
const replyNodeFormView = document.querySelector("#reply-node-form-view");
const cancelReplyNodeButton = document.querySelector("#cancel-reply-node");
const replyNodeForm = document.querySelector("#reply-node-form");
const replyNodeText = document.querySelector("#reply-node-text");
const replyWordCount = document.querySelector("#reply-word-count");
const replyFormError = document.querySelector("#reply-form-error");
const submitReplyNodeButton = document.querySelector("#submit-reply-node");
const replyingTo = document.querySelector("#replying-to");

const readThreadButton = document.querySelector("#read-thread-button");
const threadView = document.querySelector("#thread-view");
const threadContent = document.querySelector("#thread-content");
const backFromThreadButton = document.querySelector("#back-from-thread-button");

let socket = null;
let capturedNode = null;
let activePointerId = null;
let previousPointerPosition = null;
let pendingMovement = { dx: 0, dy: 0 };
let movementFrameRequested = false;

checkbox.focus();

checkbox.addEventListener("change", () => {
  continueButton.disabled = !checkbox.checked;
});

continueButton.addEventListener("click", () => {
  if (!checkbox.checked) {
    return;
  }

  overlay.remove();
  controllerApp.hidden = false;

  connectController();
});

startRootNodeButton.addEventListener("click", () => {
  clearFormMessages();
  showOnly(rootNodeFormView);
  rootNodeText.focus();
});

cancelRootNodeButton.addEventListener("click", () => {
  showOnly(readyView);
});

rootNodeText.addEventListener("input", updateWordCount);

rootNodeForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const text = rootNodeText.value.trim();
  const count = countWords(text);

  clearFormMessages();

  if (text.length === 0) {
    showFormError("Please write a contribution before submitting.");
    return;
  }

  if (count > MAX_WORDS) {
    showFormError(`Please reduce your contribution to ${MAX_WORDS} words.`);
    return;
  }

  if (!socket?.connected) {
    showFormError("The controller is not connected. Please try again.");
    return;
  }

  submitRootNodeButton.disabled = true;
  submitRootNodeButton.textContent = "Saving…";

  socket.emit("node:create-root", { text }, (result) => {
    submitRootNodeButton.disabled = false;
    submitRootNodeButton.textContent = "Add to the forest";

    if (!result?.ok) {
      showFormError(result?.error ?? "The contribution could not be saved.");
      return;
    }

    rootNodeForm.reset();
    updateWordCount();

    showOnly(readyView);
  });
});

trackpad.addEventListener("pointerdown", (event) => {
  if (!socket?.connected) {
    return;
  }

  activePointerId = event.pointerId;
  previousPointerPosition = {
    x: event.clientX,
    y: event.clientY,
  };

  trackpad.setPointerCapture(event.pointerId);
});

trackpad.addEventListener("pointermove", (event) => {
  if (event.pointerId !== activePointerId || previousPointerPosition === null) {
    return;
  }

  const bounds = trackpad.getBoundingClientRect();

  const deltaX = event.clientX - previousPointerPosition.x;
  const deltaY = event.clientY - previousPointerPosition.y;

  previousPointerPosition = {
    x: event.clientX,
    y: event.clientY,
  };

  pendingMovement.dx += deltaX / bounds.width;
  pendingMovement.dy += deltaY / bounds.height;

  sendPendingMovement();
});

trackpad.addEventListener("pointerup", stopTrackingPointer);
trackpad.addEventListener("pointercancel", stopTrackingPointer);
trackpad.addEventListener("lostpointercapture", stopTrackingPointer);

startReplyNodeButton.addEventListener("click", () => {
  if (!capturedNode) {
    return;
  }

  clearReplyFormMessages();
  replyingTo.textContent = `Replying to: “${createPreview(capturedNode.text)}”`;

  showOnly(replyNodeFormView);
  replyNodeText.focus();
});

cancelReplyNodeButton.addEventListener("click", () => {
  showOnly(readyView);
});

replyNodeText.addEventListener("input", updateReplyWordCount);

replyNodeForm.addEventListener("submit", (event) => {
  event.preventDefault();

  const text = replyNodeText.value.trim();
  const count = countWords(text);

  clearReplyFormMessages();

  if (!capturedNode) {
    showReplyFormError("The selected thought is no longer available.");
    showOnly(readyView);
    return;
  }

  if (text.length === 0) {
    showReplyFormError("Please write a reply before submitting.");
    return;
  }

  if (count > MAX_WORDS) {
    showReplyFormError(`Please reduce your reply to ${MAX_WORDS} words.`);
    return;
  }

  if (!socket?.connected) {
    showReplyFormError("The controller is not connected. Please try again.");
    return;
  }

  submitReplyNodeButton.disabled = true;
  submitReplyNodeButton.textContent = "Saving…";

  socket.emit("node:create-reply", { text }, (result) => {
    submitReplyNodeButton.disabled = false;
    submitReplyNodeButton.textContent = "Add reply";

    if (!result?.ok) {
      showReplyFormError(result?.error ?? "The reply could not be saved.");
      return;
    }

    replyNodeForm.reset();
    updateReplyWordCount();

    showOnly(readyView);
  });
});

readThreadButton.addEventListener("click", () => {
  if (!capturedNode) {
    return;
  }
  socket.emit("thread:read", {
    nodeId: capturedNode.id,
  });
});

backFromThreadButton.addEventListener("click", () => {
  threadView.hidden = true;
  readyView.hidden = false;
  showOnly(readyView);
});

function connectController() {
  showOnly(connectingView);

  socket = io();

  socket.on("connect", () => {
    socket.emit("controller:register", (result) => {
      if (result.accepted) {
        showAcceptedController(result.colour);
        return;
      }

      if (result.reason === "full") {
        showOnly(fullView);
        return;
      }

      showOnly(errorView);
    });
  });

  socket.on("controller:capture", ({ node }) => {
    capturedNode = node;

    if (!node) {
      startReplyNodeButton.disabled = true;
      readThreadButton.disabled = true;

      captureStatus.textContent =
        "Move your object over a question (orange) or reply (yellow) to select it.";

      captureStatus.classList.remove(
        "capture-status--root",
        "capture-status--reply",
      );

      return;
    }

    const isRootNode = node.parentId === null;

    startReplyNodeButton.disabled = false;
    readThreadButton.disabled = false;

    captureStatus.textContent = `"${node.text ?? ""}"`;
    captureStatus.classList.toggle("capture-status--root", isRootNode);
    captureStatus.classList.toggle("capture-status--reply", !isRootNode);
  });

  socket.on("thread:read", (payload) => {
    readyView.hidden = true;
    threadView.hidden = false;

    showOnly(threadView);
    renderThread(payload.rootNode, payload.nodes, payload.selectedNodeId);
  });

  socket.on("disconnect", () => {
    stopTrackingPointer();
    showOnly(errorView);
  });

  socket.on("connect_error", () => {
    showOnly(errorView);
  });
}

function showAcceptedController(colour) {
  colourPreview.style.backgroundColor = colour;
  showOnly(readyView);
}

function updateWordCount() {
  const count = countWords(rootNodeText.value);

  wordCount.textContent = `${count} / ${MAX_WORDS} words`;
  wordCount.style.color = count > MAX_WORDS ? "#a40000" : "";
}

function countWords(text) {
  const trimmedText = text.trim();

  return trimmedText === "" ? 0 : trimmedText.split(/\s+/).length;
}

function showFormError(message) {
  formError.textContent = message;
  formError.hidden = false;
}

function clearFormMessages() {
  formError.textContent = "";
  formError.hidden = true;
}

function sendPendingMovement() {
  if (movementFrameRequested) {
    return;
  }

  movementFrameRequested = true;

  requestAnimationFrame(() => {
    movementFrameRequested = false;

    if (
      !socket?.connected ||
      (pendingMovement.dx === 0 && pendingMovement.dy === 0)
    ) {
      return;
    }

    socket.volatile.emit("controller:move", pendingMovement);

    pendingMovement = { dx: 0, dy: 0 };
  });
}

function stopTrackingPointer(event) {
  if (event && event.pointerId !== activePointerId) {
    return;
  }

  activePointerId = null;
  previousPointerPosition = null;
}

function showOnly(viewToShow) {
  const views = [
    connectingView,
    readyView,
    rootNodeFormView,
    replyNodeFormView,
    fullView,
    errorView,
    threadView,
  ];

  for (const view of views) {
    view.hidden = view !== viewToShow;
  }
}

function createPreview(text) {
  const normalizedText = text.replace(/\s+/g, " ").trim();
  const maximumLength = 80;

  if (normalizedText.length <= maximumLength) {
    return normalizedText;
  }

  return `${normalizedText.slice(0, maximumLength - 1)}…`;
}

function updateReplyWordCount() {
  const count = countWords(replyNodeText.value);

  replyWordCount.textContent = `${count} / ${MAX_WORDS} words`;
  replyWordCount.style.color = count > MAX_WORDS ? "#a40000" : "";
}

function showReplyFormError(message) {
  replyFormError.textContent = message;
  replyFormError.hidden = false;
}

function clearReplyFormMessages() {
  replyFormError.textContent = "";
  replyFormError.hidden = true;
}
function renderThread(rootNode, nodes, selectedNodeId) {
  threadContent.replaceChildren();

  const childrenByParentId = new Map();

  for (const node of nodes) {
    if (!childrenByParentId.has(node.parentId)) {
      childrenByParentId.set(node.parentId, []);
    }

    childrenByParentId.get(node.parentId).push(node);
  }

  const fragment = document.createDocumentFragment();

  appendThreadNodes(fragment, rootNode, childrenByParentId, selectedNodeId);

  threadContent.append(fragment);

  threadContent.querySelector(".thread-node--selected")?.scrollIntoView({
    behavior: "smooth",
    block: "center",
  });
}

function appendThreadNodes(
  container,
  node,
  childrenByParentId,
  selectedNodeId,
  depth = 0,
) {
  const item = document.createElement("article");
  item.className = "thread-node";

  const isRootNode = node.parentId === null;
  const isSelectedNode = node.id === selectedNodeId;

  item.classList.toggle("thread-node--root", isRootNode);
  item.classList.toggle("thread-node--reply", !isRootNode);
  item.classList.toggle("thread-node--selected", isSelectedNode);

  // Never visually indent more than three levels.
  item.style.setProperty("--thread-depth", Math.min(depth, 3));

  const text = document.createElement("p");
  text.className = "thread-node__text";
  text.textContent = node.text ?? "";

  item.append(text);
  container.append(item);

  const children = childrenByParentId.get(node.id) ?? [];

  for (const child of children) {
    appendThreadNodes(
      container,
      child,
      childrenByParentId,
      selectedNodeId,
      depth + 1,
    );
  }
}

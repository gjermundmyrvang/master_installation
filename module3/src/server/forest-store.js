import { randomUUID } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";
import path from "node:path";

const EMPTY_FOREST = {
  version: 1,
  updatedAt: null,
  nodes: [],
};

export class ForestStore {
  constructor(filePath) {
    this.filePath = filePath;
    this.directory = path.dirname(filePath);
    this.forest = structuredClone(EMPTY_FOREST);
    this.mutationQueue = Promise.resolve();
  }

  async load() {
    await mkdir(this.directory, { recursive: true });

    try {
      const fileContents = await readFile(this.filePath, "utf8");
      const parsed = JSON.parse(fileContents);

      this.forest = validateForest(parsed);

      return this.getForest();
    } catch (error) {
      if (error.code === "ENOENT") {
        this.forest = structuredClone(EMPTY_FOREST);
        return this.getForest();
      }

      if (error instanceof SyntaxError) {
        throw new Error(
          `Could not parse persisted forest data at ${this.filePath}.`,
        );
      }

      throw error;
    }
  }

  getForest() {
    return structuredClone(this.forest);
  }

  getNodes() {
    return structuredClone(this.forest.nodes);
  }

  async createRootNode(text) {
    return this.enqueueMutation(() => {
      const createdAt = new Date().toISOString();
      const id = randomUUID();

      return {
        id,
        parentId: null,
        rootId: id,
        text,
        createdAt,
      };
    });
  }

  async createReplyNode(parentId, text) {
    return this.enqueueMutation(() => {
      const parentNode = this.forest.nodes.find((node) => node.id === parentId);

      if (!parentNode) {
        throw new Error("The selected thought no longer exists.");
      }

      return {
        id: randomUUID(),
        parentId: parentNode.id,
        rootId: parentNode.rootId,
        text,
        createdAt: new Date().toISOString(),
      };
    });
  }

  async enqueueMutation(createNode) {
    const operation = async () => {
      const node = createNode();

      this.forest.nodes.push(node);
      this.forest.updatedAt = node.createdAt;

      await this.save();

      return structuredClone(node);
    };

    this.mutationQueue = this.mutationQueue.then(operation, operation);

    return this.mutationQueue;
  }

  async save() {
    const temporaryFilePath = `${this.filePath}.tmp`;
    const content = `${JSON.stringify(this.forest, null, 2)}\n`;

    await writeFile(temporaryFilePath, content, "utf8");
    await rename(temporaryFilePath, this.filePath);
  }
}

function validateForest(value) {
  if (
    typeof value !== "object" ||
    value === null ||
    Array.isArray(value) ||
    value.version !== 1 ||
    !Array.isArray(value.nodes)
  ) {
    throw new Error("Persisted forest data has an unsupported structure.");
  }

  const nodeIds = new Set();

  const nodes = value.nodes.map((node) => {
    if (
      typeof node !== "object" ||
      node === null ||
      typeof node.id !== "string" ||
      typeof node.rootId !== "string" ||
      (node.parentId !== null && typeof node.parentId !== "string") ||
      typeof node.text !== "string" ||
      typeof node.createdAt !== "string"
    ) {
      throw new Error("Persisted forest data contains an invalid node.");
    }

    if (nodeIds.has(node.id)) {
      throw new Error("Persisted forest data contains duplicate node IDs.");
    }

    nodeIds.add(node.id);

    return {
      id: node.id,
      parentId: node.parentId,
      rootId: node.rootId,
      text: node.text,
      createdAt: node.createdAt,
    };
  });

  for (const node of nodes) {
    if (node.parentId === null) {
      if (node.rootId !== node.id) {
        throw new Error("A root node must use its own ID as rootId.");
      }

      continue;
    }

    const parent = nodes.find((candidate) => candidate.id === node.parentId);

    if (!parent || parent.rootId !== node.rootId) {
      throw new Error("Persisted forest data contains an invalid parent link.");
    }
  }

  return {
    version: 1,
    updatedAt: typeof value.updatedAt === "string" ? value.updatedAt : null,
    nodes,
  };
}

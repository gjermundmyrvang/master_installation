import express from "express";
import { createServer } from "node:http";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { Server } from "socket.io";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const httpServer = createServer(app);
const io = new Server(httpServer);

const port = Number(process.env.PORT ?? 3000);
const publicDirectory = path.resolve(__dirname, "../../public");

app.use(express.static(publicDirectory));
app.use("/src/client", express.static(path.resolve(__dirname, "../client")));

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
    timestamp: new Date().toISOString(),
  });
});

io.on("connection", (socket) => {
  console.log(`Client connected: ${socket.id}`);

  io.emit("client-count", io.engine.clientsCount);

  socket.on("disconnect", (reason) => {
    console.log(`Client disconnected: ${socket.id} (${reason})`);

    io.emit("client-count", io.engine.clientsCount);
  });
});

httpServer.listen(port, "0.0.0.0", () => {
  console.log(`Server running at http://localhost:${port}`);
  console.log(`Projector display: http://localhost:${port}/display`);
  console.log(`Phone controller: http://localhost:${port}/controller`);
});

const connectionStatus = document.querySelector("#connection-status");
const clientCount = document.querySelector("#client-count");

const socket = io();

socket.on("connect", () => {
  connectionStatus.textContent = "Connected";
});

socket.on("disconnect", () => {
  connectionStatus.textContent = "Disconnected";
});

socket.on("client-count", (count) => {
  clientCount.textContent = String(count);
});

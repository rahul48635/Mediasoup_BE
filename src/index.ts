import express from "express";
import http from "http";
import { MediasoupService } from "./services/mediasoupservice.js";
import { SignalingServer } from "./signaling/signaling_server.js";

const app = express();
const server = http.createServer(app);

app.use(express.static("public"));

const mediasoupService = new MediasoupService();
await mediasoupService.init();

new SignalingServer(server, mediasoupService);

server.listen(3001, () => {
  console.log("Server running on http://localhost:3001");
});

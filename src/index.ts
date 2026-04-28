import express from "express";
import fs from "node:fs";
import https from "https";
import http from "http";
import { MediasoupService } from "./services/mediasoupservice.js";
import { SignalingServer } from "./signaling/signaling_server.js";

const app = express();
const server = http.createServer(
  // {
  //   key: fs.readFileSync("./services"),
  //   cert: fs.readFileSync("./services"),
  // },
  app,
);

app.use(express.static("public"));

const mediasoupService = new MediasoupService();
await mediasoupService.init();

new SignalingServer(server, mediasoupService);

server.listen(3005, "0.0.0.0", () => {
  console.log("Server running on http://localhost:3005");
});

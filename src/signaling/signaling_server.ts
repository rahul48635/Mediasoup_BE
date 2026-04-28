import { WebSocketServer, WebSocket } from "ws";
import type { Server } from "http";
import { MediasoupService } from "../services/mediasoupservice.js";
import type { ClientMessage, ServerMessage } from "../types/message.js";

interface ExtendedWebSocket extends WebSocket {
  participantId?: string;
  roomId?: string;
}

interface Participant {
  id: string;
  ws: WebSocket;
}

interface Room {
  id: string;
  participants: Map<string, Participant>;
}

export class SignalingServer {
  private wss: WebSocketServer;
  private rooms = new Map<string, Room>();
  private clients = new Map<string, WebSocket>();

  constructor(
    server: Server,
    private mediasoup: MediasoupService,
  ) {
    this.wss = new WebSocketServer({ server });
    this.handleConnections();
  }

  private handleConnections(): void {
    this.wss.on("connection", (ws: ExtendedWebSocket) => {
      console.log("New WebSocket connection");

      ws.on("message", async (message: Buffer) => {
        try {
          const data = JSON.parse(message.toString()) as ClientMessage;

          switch (data.type) {
            case "join":
              await this.handleJoin(ws, data.roomId, data.participantId);
              break;

            case "getRtpCapabilities":
              this.send(ws, {
                type: "rtpCapabilities",
                data: this.mediasoup.getRtpCapabilities(),
              });
              break;

            case "createProducerTransport":
              await this.handleCreateProducerTransport(ws, data.participantId);
              break;

            case "connectProducerTransport":
              await this.handleConnectProducerTransport(
                ws,
                data.participantId,
                data.transportId,
                data.dtlsParameters,
              );
              break;

            case "produce":
              await this.handleProduce(
                ws,
                data.participantId,
                data.transportId,
                data.kind,
                data.rtpParameters,
              );
              break;

            case "createConsumerTransport":
              await this.handleCreateConsumerTransport(ws, data.participantId);
              break;

            case "connectConsumerTransport":
              await this.handleConnectConsumerTransport(
                ws,
                data.participantId,
                data.transportId,
                data.dtlsParameters,
              );
              break;

            case "consume":
              await this.handleConsume(
                ws,
                data.participantId,
                data.transportId,
                data.producerParticipantId,
                data.producerId,
                data.rtpCapabilities,
              );
              break;

            case "getProducers":
              await this.handleGetProducers(ws, data.participantId);
              break;
          }
        } catch (error) {
          console.error("Error handling message:", error);
          this.send(ws, {
            type: "error",
            message: error instanceof Error ? error.message : "Unknown error",
          });
        }
      });

      ws.on("close", () => {
        if (ws.participantId) {
          this.handleDisconnect(ws.participantId);
        }
      });
    });
  }

  private async handleJoin(
    ws: ExtendedWebSocket,
    roomId: string,
    participantId: string,
  ): Promise<void> {
    ws.participantId = participantId;
    ws.roomId = roomId;

    let room = this.rooms.get(roomId);
    if (!room) {
      room = {
        id: roomId,
        participants: new Map(),
      };
      this.rooms.set(roomId, room);
    }

    room.participants.set(participantId, {
      id: participantId,
      ws,
    });

    this.clients.set(participantId, ws);

    this.mediasoup.addParticipant(participantId);

    const existingProducers =
      this.mediasoup.getAvailableProducers(participantId);

    this.send(ws, {
      type: "joined",
      participantId,
      existingProducers,
    });

    this.broadcastToRoom(
      roomId,
      {
        type: "participantJoined",
        participantId,
      },
      participantId,
    );

    console.log(`Participant ${participantId} joined room ${roomId}`);
  }

  private async handleCreateProducerTransport(
    ws: WebSocket,
    participantId: string,
  ): Promise<void> {
    const { params } =
      await this.mediasoup.createProducerTransport(participantId);

    this.send(ws, {
      type: "producerTransportCreated",
      data: params,
    });
  }

  private async handleConnectProducerTransport(
    ws: WebSocket,
    participantId: string,
    transportId: string,
    dtlsParameters: any,
  ): Promise<void> {
    await this.mediasoup.connectProducerTransport(
      participantId,
      transportId,
      dtlsParameters,
    );

    this.send(ws, {
      type: "producerTransportConnected",
    });
  }

  private async handleProduce(
    ws: WebSocket,
    participantId: string,
    transportId: string,
    kind: "audio" | "video",
    rtpParameters: any,
  ): Promise<void> {
    const producerId = await this.mediasoup.produce(
      participantId,
      transportId,
      kind,
      rtpParameters,
    );

    this.send(ws, {
      type: "produced",
      id: producerId,
    });

    const roomId = (ws as ExtendedWebSocket).roomId!;
    this.broadcastToRoom(
      roomId,
      {
        type: "newProducer",
        participantId,
        producerId,
        kind,
      },
      participantId,
    );
  }

  private async handleCreateConsumerTransport(
    ws: WebSocket,
    participantId: string,
  ): Promise<void> {
    const { params } =
      await this.mediasoup.createConsumerTransport(participantId);

    this.send(ws, {
      type: "consumerTransportCreated",
      data: params,
    });
  }

  private async handleConnectConsumerTransport(
    ws: WebSocket,
    participantId: string,
    transportId: string,
    dtlsParameters: any,
  ): Promise<void> {
    await this.mediasoup.connectConsumerTransport(
      participantId,
      transportId,
      dtlsParameters,
    );

    this.send(ws, {
      type: "consumerTransportConnected",
    });
  }

  private async handleConsume(
    ws: WebSocket,
    participantId: string,
    transportId: string,
    producerParticipantId: string,
    producerId: string,
    rtpCapabilities: any,
  ): Promise<void> {
    const consumerData = await this.mediasoup.consume(
      participantId,
      transportId,
      producerParticipantId,
      producerId,
      rtpCapabilities,
    );

    this.send(ws, {
      type: "consumed",
      data: consumerData,
    });

    await this.mediasoup.resumeConsumer(participantId, consumerData.id);
  }

  private async handleGetProducers(
    ws: WebSocket,
    participantId: string,
  ): Promise<void> {
    const producers = this.mediasoup.getAvailableProducers(participantId);
    this.send(ws, {
      type: "producers",
      data: producers,
    });
  }

  private handleDisconnect(participantId: string): void {
    console.log(`Participant ${participantId} disconnected`);

    const ws = this.clients.get(participantId) as ExtendedWebSocket;
    const roomId = ws?.roomId;

    this.clients.delete(participantId);
    this.mediasoup.removeParticipant(participantId);

    if (roomId) {
      const room = this.rooms.get(roomId);
      if (room) {
        room.participants.delete(participantId);

        this.broadcastToRoom(roomId, {
          type: "participantLeft",
          participantId,
        });

        if (room.participants.size === 0) {
          this.rooms.delete(roomId);
        }
      }
    }
  }

  private send(ws: WebSocket, payload: ServerMessage): void {
    if (ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify(payload));
    }
  }

  private broadcastToRoom(
    roomId: string,
    payload: ServerMessage,
    excludeParticipantId?: string,
  ): void {
    const room = this.rooms.get(roomId);
    if (!room) return;

    for (const [id, participant] of room.participants) {
      if (id !== excludeParticipantId) {
        this.send(participant.ws, payload);
      }
    }
  }
}

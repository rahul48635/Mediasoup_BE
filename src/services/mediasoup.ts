import * as mediasoup from "mediasoup";
import type {
  Worker,
  Router,
  WebRtcTransport,
  Producer,
  Consumer,
  RtpCapabilities,
  RtpParameters,
  DtlsParameters,
  MediaKind,
} from "mediasoup/types";

interface Participant {
  id: string;
  transport: Map<string, WebRtcTransport>;
  producer: Map<string, Producer>;
  consumer: Map<string, Consumer>;
}

export class Mediasoup {
  #worker!: Worker;
  #router!: Router;
  #participant = new Map<string, Participant>();

  async init(): Promise<void> {
    this.#worker = await mediasoup.createWorker();
    this.#router = await this.#worker.createRouter({
      mediaCodecs: [
        {
          kind: "audio",
          mimeType: "audio/opus",
          channels: 2,
          clockRate: 48000,
        },
        {
          kind: "video",
          mimeType: "video/VP8",
          clockRate: 90000,
        },
      ],
    });
    console.log("Mediasoup initialized");
  }

  addParticipant(participantId: string): void {
    if (!this.#participant.has(participantId)) {
      this.#participant.set(participantId, {
        id: participantId,
        transport: new Map(),
        producer: new Map(),
        consumer: new Map(),
      });
    }
  }

  async removeParticipant(participantId: string): Promise<void> {
    const participant = this.#participant.get(participantId);
    if (!participant) return;
    for (let transport of participant.transport.values()) {
      if (participantId === participant.id) {
        transport.close();
      }
    }
    for (let otherParticipants of this.#participant.values()) {
      if (otherParticipants.id === participantId) continue;

      for (let [consumerId, consumer] of otherParticipants.consumer) {
        if (
          consumer.producerId &&
          participant.producer.has(consumer.producerId)
        ) {
          consumer.close();
          otherParticipants.consumer.delete(consumerId);
        }
      }
    }
  }
}

import * as mediasoup from "mediasoup";
import type {
  Worker,
  Router,
  WebRtcTransport,
  Producer,
  Consumer,
  RtpCapabilities,
  MediaKind,
  DtlsParameters,
  RtpParameters,
} from "mediasoup/types";

interface Participant {
  id: string;
  transports: Map<string, WebRtcTransport>;
  producers: Map<string, Producer>;
  consumers: Map<string, Consumer>;
}

export class MediasoupService {
  #worker!: Worker;
  #router!: Router;
  #participants = new Map<string, Participant>();

  async init(): Promise<void> {
    this.#worker = await mediasoup.createWorker();

    this.#router = await this.#worker.createRouter({
      mediaCodecs: [
        {
          kind: "audio",
          mimeType: "audio/opus",
          clockRate: 48000,
          channels: 2,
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

  getRtpCapabilities(): RtpCapabilities {
    return this.#router.rtpCapabilities;
  }

  addParticipant(participantId: string): void {
    if (!this.#participants.has(participantId)) {
      this.#participants.set(participantId, {
        id: participantId,
        transports: new Map(),
        producers: new Map(),
        consumers: new Map(),
      });
    }
  }

  async removeParticipant(participantId: string): Promise<void> {
    const participant = this.#participants.get(participantId);
    if (!participant) return;

    for (const transport of participant.transports.values()) {
      transport.close();
    }

    for (const otherParticipant of this.#participants.values()) {
      if (otherParticipant.id === participantId) continue;

      for (const [consumerId, consumer] of otherParticipant.consumers) {
        if (
          consumer.producerId &&
          participant.producers.has(consumer.producerId)
        ) {
          consumer.close();
          otherParticipant.consumers.delete(consumerId);
        }
      }
    }

    this.#participants.delete(participantId);
  }

  // FIX: Use 0.0.0.0 with announcedIp so remote clients (phone) can connect
  // Replace 192.168.2.131 with your PC's actual LAN IP
  private getTransportOptions() {
    return {
      listenIps: [
        {
          ip: "0.0.0.0",
          announcedIp: "192.168.2.121", // <-- your PC's LAN IP
        },
      ],
      enableUdp: true,
      enableTcp: true,
      preferUdp: true,
      initialAvailableOutgoingBitrate: 1_000_000,
    };
  }

  async createProducerTransport(participantId: string): Promise<{
    transport: WebRtcTransport;
    params: {
      id: string;
      iceParameters: any;
      iceCandidates: any;
      dtlsParameters: any;
    };
  }> {
    const participant = this.#participants.get(participantId);
    if (!participant) throw new Error("Participant not found");

    const transport = await this.#router.createWebRtcTransport(
      this.getTransportOptions(),
    );

    participant.transports.set(transport.id, transport);

    return {
      transport,
      params: {
        id: transport.id,
        iceParameters: transport.iceParameters,
        iceCandidates: transport.iceCandidates,
        dtlsParameters: transport.dtlsParameters,
      },
    };
  }

  async connectProducerTransport(
    participantId: string,
    transportId: string,
    dtlsParameters: DtlsParameters,
  ): Promise<void> {
    const participant = this.#participants.get(participantId);
    if (!participant) throw new Error("Participant not found");

    const transport = participant.transports.get(transportId);
    if (!transport) throw new Error("Transport not found");

    await transport.connect({ dtlsParameters });
  }

  async produce(
    participantId: string,
    transportId: string,
    kind: MediaKind,
    rtpParameters: RtpParameters,
  ): Promise<string> {
    const participant = this.#participants.get(participantId);
    if (!participant) throw new Error("Participant not found");

    const transport = participant.transports.get(transportId);
    if (!transport) throw new Error("Transport not found");

    const producer = await transport.produce({ kind, rtpParameters });
    participant.producers.set(producer.id, producer);

    console.log(
      `Participant ${participantId} created producer ${producer.id} (${kind})`,
    );

    return producer.id;
  }

  async createConsumerTransport(participantId: string): Promise<{
    transport: WebRtcTransport;
    params: {
      id: string;
      iceParameters: any;
      iceCandidates: any;
      dtlsParameters: any;
    };
  }> {
    const participant = this.#participants.get(participantId);
    if (!participant) throw new Error("Participant not found");

    const transport = await this.#router.createWebRtcTransport(
      this.getTransportOptions(),
    );

    participant.transports.set(transport.id, transport);

    return {
      transport,
      params: {
        id: transport.id,
        iceParameters: transport.iceParameters,
        iceCandidates: transport.iceCandidates,
        dtlsParameters: transport.dtlsParameters,
      },
    };
  }

  async connectConsumerTransport(
    participantId: string,
    transportId: string,
    dtlsParameters: DtlsParameters,
  ): Promise<void> {
    const participant = this.#participants.get(participantId);
    if (!participant) throw new Error("Participant not found");

    const transport = participant.transports.get(transportId);
    if (!transport) throw new Error("Transport not found");

    await transport.connect({ dtlsParameters });
  }

  async consume(
    participantId: string,
    transportId: string,
    producerParticipantId: string,
    producerId: string,
    rtpCapabilities: RtpCapabilities,
  ): Promise<{
    id: string;
    producerId: string;
    kind: MediaKind;
    rtpParameters: any;
  }> {
    const participant = this.#participants.get(participantId);
    if (!participant) throw new Error("Consumer participant not found");

    const transport = participant.transports.get(transportId);
    if (!transport) throw new Error("Transport not found");

    const producerParticipant = this.#participants.get(producerParticipantId);
    if (!producerParticipant) throw new Error("Producer participant not found");

    const producer = producerParticipant.producers.get(producerId);
    if (!producer) throw new Error("Producer not found");

    if (!this.#router.canConsume({ producerId, rtpCapabilities })) {
      throw new Error("Cannot consume");
    }

    const consumer = await transport.consume({
      producerId,
      rtpCapabilities,
      paused: false,
    });

    participant.consumers.set(consumer.id, consumer);

    return {
      id: consumer.id,
      producerId: consumer.producerId,
      kind: consumer.kind,
      rtpParameters: consumer.rtpParameters,
    };
  }

  // FIX: Added resumeConsumer in case consumer starts paused
  async resumeConsumer(
    participantId: string,
    consumerId: string,
  ): Promise<void> {
    const participant = this.#participants.get(participantId);
    if (!participant) throw new Error("Participant not found");

    const consumer = participant.consumers.get(consumerId);
    if (!consumer) throw new Error("Consumer not found");

    await consumer.resume();
  }

  getAvailableProducers(participantId: string): Array<{
    participantId: string;
    producerId: string;
    kind: MediaKind;
  }> {
    const availableProducers: Array<{
      participantId: string;
      producerId: string;
      kind: MediaKind;
    }> = [];

    for (const [pid, participant] of this.#participants) {
      if (pid === participantId) continue;

      for (const [producerId, producer] of participant.producers) {
        availableProducers.push({
          participantId: pid,
          producerId,
          kind: producer.kind,
        });
      }
    }

    return availableProducers;
  }

  getParticipant(participantId: string): Participant | undefined {
    return this.#participants.get(participantId);
  }

  getParticipantIds(): string[] {
    return Array.from(this.#participants.keys());
  }
}

// Base message type
export interface WSMessage {
  type: string;
  [key: string]: any;
}

// Client -> Server Messages
export interface JoinMessage {
  type: "join";
  participantId: string;
  roomId: string;
}

export interface GetRtpCapabilitiesMessage {
  type: "getRtpCapabilities";
}

export interface CreateProducerTransportMessage {
  type: "createProducerTransport";
  participantId: string;
}

export interface ConnectProducerTransportMessage {
  type: "connectProducerTransport";
  participantId: string;
  transportId: string;
  dtlsParameters: any;
}

export interface ProduceMessage {
  type: "produce";
  participantId: string;
  transportId: string;
  kind: "audio" | "video";
  rtpParameters: any;
}

export interface CreateConsumerTransportMessage {
  type: "createConsumerTransport";
  participantId: string;
}

export interface ConnectConsumerTransportMessage {
  type: "connectConsumerTransport";
  participantId: string;
  transportId: string;
  dtlsParameters: any;
}

export interface ConsumeMessage {
  type: "consume";
  participantId: string;
  transportId: string;
  producerParticipantId: string;
  producerId: string;
  rtpCapabilities: any;
}

export interface GetProducersMessage {
  type: "getProducers";
  participantId: string;
}

// Server -> Client Messages
export interface JoinedMessage {
  type: "joined";
  participantId: string;
  existingProducers: Array<{
    participantId: string;
    producerId: string;
    kind: "audio" | "video";
  }>;
}

export interface RtpCapabilitiesMessage {
  type: "rtpCapabilities";
  data: any;
}

export interface ProducerTransportCreatedMessage {
  type: "producerTransportCreated";
  data: {
    id: string;
    iceParameters: any;
    iceCandidates: any;
    dtlsParameters: any;
  };
}

export interface ProducerTransportConnectedMessage {
  type: "producerTransportConnected";
}

export interface ProducedMessage {
  type: "produced";
  id: string;
}

export interface ConsumerTransportCreatedMessage {
  type: "consumerTransportCreated";
  data: {
    id: string;
    iceParameters: any;
    iceCandidates: any;
    dtlsParameters: any;
  };
}

export interface ConsumerTransportConnectedMessage {
  type: "consumerTransportConnected";
}

export interface ConsumedMessage {
  type: "consumed";
  data: {
    id: string;
    producerId: string;
    kind: "audio" | "video";
    rtpParameters: any;
  };
}

export interface ProducersMessage {
  type: "producers";
  data: Array<{
    participantId: string;
    producerId: string;
    kind: "audio" | "video";
  }>;
}

export interface ParticipantJoinedMessage {
  type: "participantJoined";
  participantId: string;
}

export interface NewProducerMessage {
  type: "newProducer";
  participantId: string;
  producerId: string;
  kind: "audio" | "video";
}

export interface ParticipantLeftMessage {
  type: "participantLeft";
  participantId: string;
}

export interface ErrorMessage {
  type: "error";
  message: string;
}

export type ClientMessage =
  | JoinMessage
  | GetRtpCapabilitiesMessage
  | CreateProducerTransportMessage
  | ConnectProducerTransportMessage
  | ProduceMessage
  | CreateConsumerTransportMessage
  | ConnectConsumerTransportMessage
  | ConsumeMessage
  | GetProducersMessage;

export type ServerMessage =
  | JoinedMessage
  | RtpCapabilitiesMessage
  | ProducerTransportCreatedMessage
  | ProducerTransportConnectedMessage
  | ProducedMessage
  | ConsumerTransportCreatedMessage
  | ConsumerTransportConnectedMessage
  | ConsumedMessage
  | ProducersMessage
  | ParticipantJoinedMessage
  | NewProducerMessage
  | ParticipantLeftMessage
  | ErrorMessage;

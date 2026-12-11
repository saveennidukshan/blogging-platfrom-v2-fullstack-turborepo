import { beforeEach, describe, expect, it, vi } from "vitest";

const { producerMock, kafkaConstructorMock } = vi.hoisted(() => {
  const producer = {
    connect: vi.fn().mockResolvedValue(undefined),
    disconnect: vi.fn().mockResolvedValue(undefined),
    send: vi.fn().mockResolvedValue([]),
  };

  return {
    producerMock: producer,
    kafkaConstructorMock: vi.fn(() => ({
      producer: () => producer,
    })),
  };
});

vi.mock("kafkajs", () => ({
  Kafka: kafkaConstructorMock,
}));

import {
  connectKafka,
  disconnectKafka,
  produceEvent,
} from "../../../src/infrastructure/kafka/kafkaProducer.js";

describe("Kafka producer adapter", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("connects and disconnects the underlying producer", async () => {
    await connectKafka();
    await disconnectKafka();

    expect(producerMock.connect).toHaveBeenCalledOnce();
    expect(producerMock.disconnect).toHaveBeenCalledOnce();
  });

  it("serializes the event and attaches the event headers", async () => {
    const event = {
      eventId: "event-123",
      type: "USER_REGISTERED",
      version: 2,
      userId: "user-123",
    };

    await produceEvent("auth.events", 42, event);

    expect(producerMock.send).toHaveBeenCalledWith({
      topic: "auth.events",
      acks: -1,
      messages: [
        {
          key: "42",
          value: JSON.stringify(event),
          headers: {
            "event-id": "event-123",
            "event-type": "USER_REGISTERED",
            "schema-version": "2",
          },
        },
      ],
    });
  });

  it("defaults the schema-version header to version 1", async () => {
    await produceEvent("auth.events", "user-123", {
      eventId: "event-default",
      type: "USER_CREATED",
    });

    expect(producerMock.send).toHaveBeenCalledWith(
      expect.objectContaining({
        messages: [
          expect.objectContaining({
            headers: expect.objectContaining({
              "schema-version": "1",
            }),
          }),
        ],
      }),
    );
  });

  it("propagates Kafka send failures", async () => {
    const error = new Error("Kafka unavailable");
    producerMock.send.mockRejectedValueOnce(error);

    await expect(
      produceEvent("auth.events", "user-123", {
        eventId: "event-failure",
        type: "USER_CREATED",
      }),
    ).rejects.toBe(error);
  });
});

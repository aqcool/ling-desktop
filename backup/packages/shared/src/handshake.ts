export interface HelloMessage {
  type: "ling-hello";
  version: string;
  platform: string;
  arch: string;
  pid: number;
}

export interface HelloAckMessage {
  type: "ling-hello-ack";
  version: string;
  clientId: string;
}

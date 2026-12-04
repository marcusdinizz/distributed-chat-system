import {
  HttpTransportType,
  HubConnection,
  HubConnectionBuilder,
  LogLevel,
} from '@microsoft/signalr';
import { API_URL } from './api';

export const HUB_METHODS = {
  JOIN_CONVERSATION: 'JoinConversation',
  LEAVE_CONVERSATION: 'LeaveConversation',
  SEND_MESSAGE: 'SendMessage',
  SEND_BROADCAST: 'SendBroadcast',
} as const;

export const HUB_EVENTS = {
  RECEIVE_MESSAGE: 'ReceiveMessage',
} as const;

export const RECONNECT_DELAYS_MS = [0, 1000, 2000, 5000];

export function createChatConnection(token: string): HubConnection {
  const hubUrl = `${API_URL}/hubs/chat`;

  return new HubConnectionBuilder()
    .withUrl(hubUrl, {
      skipNegotiation: true,
      transport: HttpTransportType.WebSockets,
      accessTokenFactory: () => token,
    })
    .withAutomaticReconnect(RECONNECT_DELAYS_MS)
    .configureLogging(LogLevel.Warning)
    .build();
}

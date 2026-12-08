import { HubConnectionBuilder, LogLevel } from "@microsoft/signalr";
export function connect() {
  return new HubConnectionBuilder()
    .withUrl("/hubs/diagram")
    .withAutomaticReconnect()
    .configureLogging(LogLevel.Error)
    .build();
}

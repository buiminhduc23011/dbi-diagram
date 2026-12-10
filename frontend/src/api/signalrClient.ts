import { HubConnectionBuilder, LogLevel } from "@microsoft/signalr";
export function connect() {
  const connection = new HubConnectionBuilder()
    .withUrl("/hubs/diagram")
    .withAutomaticReconnect()
    .configureLogging(LogLevel.Error)
    .build();
  connection.on("ForceLogout", () =>
    location.replace("/login?error=account_blocked"),
  );
  return connection;
}

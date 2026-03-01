import { insertMessage, getRecentMessages, createRoom, listRooms } from "./db";
import indexHtml from "../client/index.html";

type WsData = { username: string; room: string | null };

const roomMembers = new Map<string, Set<string>>();

function getOnlineUsers(room: string): string[] {
  return [...(roomMembers.get(room) ?? [])];
}

function buildRoomList() {
  const rooms = listRooms();
  return rooms.map((r) => ({
    name: r.name,
    online_count: roomMembers.get(r.name)?.size ?? 0,
  }));
}

function broadcastRoomList(server: any) {
  const msg = JSON.stringify({ type: "room_list", rooms: buildRoomList() });
  server.publish("lobby", msg);
}

const server = Bun.serve({
  port: 3000,
  routes: {
    "/": indexHtml,
  },
  fetch(req, server) {
    const url = new URL(req.url);
    if (url.pathname === "/ws") {
      const username = url.searchParams.get("username")?.trim();
      if (!username) {
        return new Response("Missing username", { status: 400 });
      }
      const upgraded = server.upgrade(req, { data: { username, room: null } });
      if (!upgraded) {
        return new Response("WebSocket upgrade failed", { status: 400 });
      }
      return undefined;
    }
    return new Response("Not found", { status: 404 });
  },
  websocket: {
    open(ws) {
      const { username } = ws.data as WsData;
      ws.subscribe("lobby");
      ws.send(JSON.stringify({ type: "room_list", rooms: buildRoomList() }));
      console.log(`${username} connected`);
    },
    message(ws, raw) {
      const data = ws.data as WsData;
      let msg: any;
      try {
        msg = JSON.parse(
          typeof raw === "string" ? raw : new TextDecoder().decode(raw),
        );
      } catch {
        ws.send(JSON.stringify({ type: "error", message: "Invalid JSON" }));
        return;
      }

      switch (msg.type) {
        case "join_room": {
          const room = msg.room?.trim();
          if (!room) {
            ws.send(
              JSON.stringify({ type: "error", message: "Room name required" }),
            );
            return;
          }

          // Leave current room if any
          if (data.room) {
            leaveRoom(ws, data, server);
          }

          // Join new room
          data.room = room;
          if (!roomMembers.has(room)) roomMembers.set(room, new Set());
          roomMembers.get(room)!.add(data.username);
          ws.subscribe(`room:${room}`);

          // Send room history
          const messages = getRecentMessages(room);
          ws.send(JSON.stringify({ type: "room_history", room, messages }));

          // Save and broadcast user joined
          const joinResult = insertMessage(room, data.username, `${data.username} joined`, "join");
          const joinMsg = JSON.stringify({
            type: "user_joined",
            room,
            username: data.username,
            online_users: getOnlineUsers(room),
            created_at: joinResult.created_at,
          });
          server.publish(`room:${room}`, joinMsg);
          ws.send(joinMsg);

          console.log(`${data.username} joined room: ${room} (${getOnlineUsers(room).length} online)`);
          broadcastRoomList(server);
          break;
        }

        case "leave_room": {
          if (data.room) {
            console.log(`${data.username} left room: ${data.room}`);
            leaveRoom(ws, data, server);
            broadcastRoomList(server);
          }
          break;
        }

        case "chat_message": {
          const content = msg.content?.trim();
          if (!content || !data.room) {
            ws.send(
              JSON.stringify({
                type: "error",
                message: !content ? "Empty message" : "Not in a room",
              }),
            );
            return;
          }

          const result = insertMessage(data.room, data.username, content, "chat");
          const chatMsg = JSON.stringify({
            type: "chat_message",
            id: result.id,
            room: data.room,
            sender: data.username,
            content,
            kind: "chat",
            created_at: result.created_at,
          });
          ws.publish(`room:${data.room}`, chatMsg); // publish excludes sender
          ws.send(chatMsg); // send to self separately
          console.log(`[${data.room}] ${data.username}: ${content}`);
          break;
        }

        case "create_room": {
          const roomName = msg.room?.trim();
          if (!roomName) {
            ws.send(
              JSON.stringify({ type: "error", message: "Room name required" }),
            );
            return;
          }
          createRoom(roomName);
          console.log(`${data.username} created room: ${roomName}`);
          broadcastRoomList(server);
          // Also send to this client since lobby publish doesn't include sender
          ws.send(
            JSON.stringify({ type: "room_list", rooms: buildRoomList() }),
          );
          break;
        }

        case "list_rooms": {
          ws.send(
            JSON.stringify({ type: "room_list", rooms: buildRoomList() }),
          );
          break;
        }

        default:
          ws.send(
            JSON.stringify({
              type: "error",
              message: `Unknown type: ${msg.type}`,
            }),
          );
      }
    },
    close(ws) {
      const data = ws.data as WsData;
      if (data.room) {
        leaveRoom(ws, data, server);
        broadcastRoomList(server);
      }
      console.log(`${data.username} disconnected`);
    },
  },
});

function leaveRoom(ws: any, data: WsData, srv: any) {
  const room = data.room!;
  roomMembers.get(room)?.delete(data.username);
  if (roomMembers.get(room)?.size === 0) roomMembers.delete(room);
  ws.unsubscribe(`room:${room}`);

  const leaveResult = insertMessage(room, data.username, `${data.username} left`, "leave");
  const leaveMsg = JSON.stringify({
    type: "user_left",
    room,
    username: data.username,
    online_users: getOnlineUsers(room),
    created_at: leaveResult.created_at,
  });
  srv.publish(`room:${room}`, leaveMsg);
  data.room = null;
}

console.log(`Chat server running on http://localhost:${server.port}`);

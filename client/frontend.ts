const $ = (id: string) => document.getElementById(id)!;

// Elements
const nameScreen = $("name-screen");
const roomListScreen = $("room-list-screen");
const chatScreen = $("chat-screen");

const usernameInput = $("username-input") as HTMLInputElement;
const joinBtn = $("join-btn");
const currentUserSpan = $("current-user");
const roomsDiv = $("rooms");
const newRoomInput = $("new-room-input") as HTMLInputElement;
const createRoomBtn = $("create-room-btn");
const backBtn = $("back-btn");
const roomNameEl = $("room-name");
const messagesDiv = $("messages");
const userList = $("user-list");
const messageInput = $("message-input") as HTMLInputElement;
const sendBtn = $("send-btn");

let ws: WebSocket | null = null;
let username = "";
let currentRoom = "";
let pendingRoom = "";

function updateUrl() {
  const params = new URLSearchParams();
  if (username) params.set("name", username);
  if (currentRoom) params.set("room", currentRoom);
  const qs = params.toString();
  history.replaceState(null, "", qs ? `/?${qs}` : "/");
}

function showView(view: "name" | "rooms" | "chat") {
  nameScreen.classList.toggle("active", view === "name");
  roomListScreen.classList.toggle("active", view === "rooms");
  chatScreen.classList.toggle("active", view === "chat");
}

function connect(name: string) {
  username = name;
  const protocol = location.protocol === "https:" ? "wss:" : "ws:";
  ws = new WebSocket(`${protocol}//${location.host}/ws?username=${encodeURIComponent(name)}`);

  ws.onopen = () => {
    currentUserSpan.textContent = name;
    updateUrl();
    if (pendingRoom) {
      joinRoom(pendingRoom);
      pendingRoom = "";
    } else {
      showView("rooms");
    }
  };

  ws.onmessage = (e) => {
    const msg = JSON.parse(e.data);
    switch (msg.type) {
      case "room_list":
        renderRoomList(msg.rooms);
        break;
      case "room_history":
        messagesDiv.replaceChildren();
        for (const m of msg.messages) {
          if (m.kind === "join" || m.kind === "leave") {
            appendSystemMessage(m.content, m.created_at);
          } else {
            appendMessage(m);
          }
        }
        scrollToBottom();
        break;
      case "chat_message":
        appendMessage(msg);
        scrollToBottom();
        break;
      case "user_joined":
        appendSystemMessage(`${msg.username} joined`, msg.created_at);
        renderUserList(msg.online_users);
        scrollToBottom();
        break;
      case "user_left":
        appendSystemMessage(`${msg.username} left`, msg.created_at);
        renderUserList(msg.online_users);
        scrollToBottom();
        break;
      case "error":
        console.error("Server error:", msg.message);
        break;
    }
  };

  ws.onclose = () => {
    showView("name");
    ws = null;
  };
}

function send(data: object) {
  ws?.send(JSON.stringify(data));
}

function renderRoomList(rooms: { name: string; online_count: number }[]) {
  roomsDiv.replaceChildren();
  for (const room of rooms) {
    const div = document.createElement("div");
    div.className = "room-item";

    const nameSpan = document.createElement("span");
    nameSpan.className = "room-name";
    nameSpan.textContent = room.name;

    const countSpan = document.createElement("span");
    countSpan.className = "online-count";
    countSpan.textContent = `${room.online_count} online`;

    div.append(nameSpan, countSpan);
    div.onclick = () => joinRoom(room.name);
    roomsDiv.appendChild(div);
  }
}

function joinRoom(room: string) {
  currentRoom = room;
  roomNameEl.textContent = room;
  messagesDiv.replaceChildren();
  userList.replaceChildren();
  showView("chat");
  send({ type: "join_room", room });
  updateUrl();
  messageInput.focus();
}

function leaveRoom() {
  send({ type: "leave_room" });
  currentRoom = "";
  updateUrl();
  showView("rooms");
  send({ type: "list_rooms" });
}

function formatTime(isoStr: string): string {
  const d = new Date(isoStr + "Z");
  const now = new Date();
  const isToday = d.toDateString() === now.toDateString();
  if (isToday) {
    return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
  }
  return d.toLocaleDateString([], { month: "short", day: "numeric" }) +
    " " + d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function appendMessage(msg: { sender: string; content: string; created_at: string }) {
  const div = document.createElement("div");
  const isSelf = msg.sender === username;
  div.className = `message${isSelf ? " self" : ""}`;

  const meta = document.createElement("div");
  meta.className = "meta";

  const senderSpan = document.createElement("span");
  senderSpan.className = "sender";
  senderSpan.textContent = msg.sender;

  const timeSpan = document.createElement("span");
  timeSpan.textContent = " " + formatTime(msg.created_at);

  meta.append(senderSpan, timeSpan);

  const body = document.createElement("div");
  body.className = "body";
  body.textContent = msg.content;

  div.append(meta, body);
  messagesDiv.appendChild(div);
}

function appendSystemMessage(text: string, createdAt?: string) {
  const div = document.createElement("div");
  div.className = "system-message";
  const time = createdAt ? formatTime(createdAt) : "";
  div.textContent = time ? `${text} \u00b7 ${time}` : text;
  messagesDiv.appendChild(div);
}

function renderUserList(users: string[]) {
  userList.replaceChildren();
  for (const u of users) {
    const li = document.createElement("li");
    li.textContent = u;
    userList.appendChild(li);
  }
}

function scrollToBottom() {
  messagesDiv.scrollTop = messagesDiv.scrollHeight;
}

// Event listeners
joinBtn.onclick = () => {
  const name = usernameInput.value.trim();
  if (name) connect(name);
};

usernameInput.onkeydown = (e) => {
  if (e.key === "Enter") joinBtn.click();
};

sendBtn.onclick = () => {
  const content = messageInput.value.trim();
  if (content && currentRoom) {
    send({ type: "chat_message", content });
    messageInput.value = "";
  }
};

messageInput.onkeydown = (e) => {
  if (e.key === "Enter") sendBtn.click();
};

createRoomBtn.onclick = () => {
  const room = newRoomInput.value.trim();
  if (room) {
    send({ type: "create_room", room });
    newRoomInput.value = "";
  }
};

newRoomInput.onkeydown = (e) => {
  if (e.key === "Enter") createRoomBtn.click();
};

backBtn.onclick = () => leaveRoom();

// Auto-connect from URL params
const params = new URLSearchParams(location.search);
const urlName = params.get("name")?.trim();
const urlRoom = params.get("room")?.trim();
if (urlName) {
  usernameInput.value = urlName;
  if (urlRoom) pendingRoom = urlRoom;
  connect(urlName);
}

// ===========================
// BASIC ELEMENTS
// ===========================
const emojiBtn = document.getElementById("emojiBtn");
const emojiPicker = document.getElementById("emojiPicker");
const themeUpload = document.getElementById("themeUpload");
const themeBtn = document.getElementById("themeBtn");
const chatMessages = document.getElementById("chatMessages");
const msgInput = document.getElementById("msgInput");
const sendBtn = document.getElementById("sendBtn");
const typingIndicator = document.getElementById("typingIndicator");
const seenLayer = document.getElementById("seen-bubble-layer");
const msgMenu = document.getElementById("msgMenu");

// ===========================
// FIX: escapeHtml FUNCTION
// ===========================
function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// ===========================
// USER DETAILS
// ===========================
const params = new URLSearchParams(location.search);
const currentUser = params.get("user");
const chatWith = params.get("chatWith");

// ===========================
// WEBSOCKET
// ===========================
const ws = new WebSocket(`ws://${location.hostname}:3000`);

ws.addEventListener("open", () => {
  ws.send(JSON.stringify({ type: "auth", user: currentUser }));
});

ws.addEventListener("message", ev => {
  try {
    const data = JSON.parse(ev.data);
    handleIncoming(data);
  } catch {
    console.warn("Invalid incoming message", ev.data);
  }
});

// ===========================
// SENDING MESSAGES
// ===========================
sendBtn.addEventListener("click", sendMessage);

msgInput.addEventListener("keydown", e => {
  if (e.key === "Enter") {
    e.preventDefault();
    sendMessage();
  }
});

msgInput.addEventListener("input", () => {
  ws.send(JSON.stringify({
    type: "typing",
    user: currentUser,
    to: chatWith,
    start: true
  }));

  clearTimeout(window._typingTimeout);
  window._typingTimeout = setTimeout(() => {
    ws.send(JSON.stringify({
      type: "typing",
      user: currentUser,
      to: chatWith,
      start: false
    }));
  }, 700);
});

function sendMessage() {
  const text = msgInput.value.trim();
  if (!text) return;

  const msg = {
    type: "chat",
    id: Date.now().toString(),
    user: currentUser,
    to: chatWith,
    text,
    ts: Date.now()
  };

  renderMessage(msg, "me");
  ws.send(JSON.stringify(msg));
  msgInput.value = "";
}

// ===========================
// HANDLE INCOMING
// ===========================
function handleIncoming(data) {
  if (!data || !data.type) return;

  if (data.type === "chat") {
    if (data.user === currentUser) return;
    if (data.user === chatWith || data.to === currentUser) {
      renderMessage(data, "them");

      setTimeout(() => {
        ws.send(JSON.stringify({
          type: "seen",
          id: data.id,
          user: currentUser,
          to: data.user
        }));
      }, 500);
    }
  }

  if (data.type === "typing" && data.user === chatWith) {
    typingIndicator.style.display = data.start ? "block" : "none";
    typingIndicator.textContent = data.start ? `${chatWith} is typing…` : "";
  }

  if (data.type === "seen") {
    showSeenBubbles(data.id);
  }

  if (data.type === "theme" && data.theme) {
    const box = document.querySelector(".chat-box");
    box.style.backgroundImage = `url(${data.theme})`;
    box.style.backgroundSize = "cover";
  }

  if (data.type === "unsend") {
    const msgEl = chatMessages.querySelector(`[data-id="${data.id}"]`);
    if (msgEl) msgEl.remove();
  }
}

// ===========================
// RENDER MESSAGE
// ===========================
function renderMessage(msg, who) {
  const div = document.createElement("div");
  div.className = "message " + (who === "me" ? "me" : "them");
  div.dataset.id = msg.id;

  div.innerHTML = `
    <div class="msg-text">${escapeHtml(msg.text)}</div>
    <div class="msg-time">${new Date(msg.ts).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit"
    })}</div>
  `;

  chatMessages.appendChild(div);
  chatMessages.scrollTop = chatMessages.scrollHeight;

  // ===========================
  // INSTAGRAM-STYLE UNSEND POPUP
  // ===========================
  if (who === "me") {
    div.addEventListener("click", e => {
      e.stopPropagation();

      const rect = div.getBoundingClientRect();

      msgMenu.style.left = rect.right - 80 + "px";
      msgMenu.style.top = rect.top - 10 + "px";

      msgMenu.style.display = "block";
      msgMenu.setAttribute("data-mid", msg.id);
    });
  }
}

// ===========================
// UNSEND ACTION
// ===========================
document.addEventListener("click", () => {
  msgMenu.style.display = "none";
});

msgMenu.addEventListener("click", () => {
  const id = msgMenu.getAttribute("data-mid");

  const msgEl = chatMessages.querySelector(`[data-id="${id}"]`);
  if (msgEl) msgEl.remove();

  ws.send(JSON.stringify({
    type: "unsend",
    id,
    user: currentUser,
    to: chatWith
  }));

  msgMenu.style.display = "none";
});

// ===========================
// SEEN BUBBLE ANIMATION
// ===========================
function showSeenBubbles(msgId) {
  const msgEl = chatMessages.querySelector(`[data-id="${msgId}"]`);
  if (!msgEl) return;

  const rect = msgEl.getBoundingClientRect();
  const cont = chatMessages.getBoundingClientRect();

  const baseX = rect.right - cont.left - 12;
  const baseY = rect.top - cont.top + rect.height - 5;

  for (let i = 0; i < 6; i++) {
    const b = document.createElement("div");
    b.className = "seen-bubble";
    b.style.left = `${baseX + (Math.random()*12 - 6)}px`;
    b.style.top = `${baseY + (Math.random()*4 - 2)}px`;

    seenLayer.appendChild(b);

    requestAnimationFrame(() => {
      b.style.transform = "translateY(-38px) scale(0.2)";
      b.style.opacity = "0";
      b.style.transition = "all 0.9s ease-out";
    });

    setTimeout(() => b.remove(), 1100);
  }
}

// ===========================
// THEME SYNC
// ===========================
themeBtn.addEventListener("click", () => themeUpload.click());

themeUpload.addEventListener("change", () => {
  const file = themeUpload.files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = () => {
    const base64 = reader.result;

    document.querySelector(".chat-box").style.backgroundImage = `url(${base64})`;

    ws.send(JSON.stringify({
      type: "theme",
      from: currentUser,
      to: chatWith,
      theme: base64
    }));
  };

  reader.readAsDataURL(file);
});

// ===========================
// EMOJI PICKER
// ===========================
emojiBtn.addEventListener("click", e => {
  e.stopPropagation();
  emojiPicker.classList.toggle("hidden");
});

emojiPicker.addEventListener("click", e => {
  if (e.target.tagName === "SPAN") {
    msgInput.value += e.target.textContent;
  }
});

document.addEventListener("click", e => {
  if (!emojiPicker.contains(e.target) && e.target !== emojiBtn) {
    emojiPicker.classList.add("hidden");
  }
});

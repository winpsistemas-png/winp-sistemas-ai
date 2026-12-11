const messages = document.querySelector("#messages");
const form = document.querySelector("#assistant-form");
const input = document.querySelector("#message");
const send = form.querySelector('button[type="submit"]');
let history = [];
let requests = 0;

function addMessage(value, who) {
  const item = document.createElement("div");
  item.className = `demo-bubble ${who}`;
  item.textContent = value;
  messages.append(item);
  messages.scrollTop = messages.scrollHeight;
  return item;
}

addMessage(
  "Olá! Sou a assistente da Winp Atendimento. Posso explicar o projeto e o piloto. O que você gostaria de saber?",
  "agent",
);
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const question = input.value.trim();
  if (!question || input.disabled) return;
  if (requests >= 8) {
    addMessage(
      "Esta conversa de teste chegou ao limite de perguntas. A equipe da Winp pode continuar pelo botão de WhatsApp.",
      "agent",
    );
    input.disabled = true;
    send.disabled = true;
    return;
  }
  addMessage(question, "customer");
  input.value = "";
  input.disabled = true;
  send.disabled = true;
  const waiting = addMessage("Pensando na resposta…", "agent");
  try {
    const response = await fetch("/api/winp/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ message: question, history }),
    });
    const data = await response.json();
    if (!response.ok || typeof data.answer !== "string") throw new Error("unavailable");
    waiting.textContent = data.answer;
    history = [
      ...history,
      { role: "user", content: question },
      { role: "assistant", content: data.answer },
    ].slice(-4);
    requests++;
  } catch {
    waiting.textContent =
      "A IA está indisponível agora. A equipe da Winp pode continuar pelo botão de WhatsApp.";
  } finally {
    input.disabled = false;
    send.disabled = false;
    input.focus();
  }
});

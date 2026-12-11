const examples = {
  loja: "Olá! Sou a assistente da loja de demonstração. Posso ajudar com produtos e horários.",
  servicos: "Olá! Sou a assistente da empresa de serviços de demonstração. Como posso ajudar?",
  clinica:
    "Olá! Sou a assistente da clínica de demonstração. Posso orientar sobre atendimento administrativo.",
  imobiliaria: "Olá! Sou a assistente da imobiliária de demonstração. O que você procura?",
};
const sector = document.querySelector("#sector");
const messages = document.querySelector("#messages");
const form = document.querySelector("#demo-form");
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
function reset() {
  history = [];
  requests = 0;
  input.disabled = false;
  send.disabled = false;
  sector.disabled = false;
  messages.replaceChildren();
  addMessage(examples[sector.value], "agent");
}
sector.addEventListener("change", reset);
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  const value = input.value.trim();
  if (!value || input.disabled) return;
  if (requests >= 8) {
    addMessage(
      "Esta demonstração chegou ao limite de perguntas. Escolha outro setor para iniciar uma nova conversa.",
      "agent",
    );
    input.disabled = true;
    send.disabled = true;
    return;
  }
  addMessage(value, "customer");
  input.value = "";
  input.disabled = true;
  send.disabled = true;
  sector.disabled = true;
  const loading = addMessage("Pensando na resposta…", "agent");
  try {
    const response = await fetch("/api/demo/chat", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ sector: sector.value, message: value, history }),
    });
    const data = await response.json();
    if (!response.ok || typeof data.answer !== "string")
      throw new Error(data.error || "unavailable");
    loading.textContent = data.answer;
    history = [
      ...history,
      { role: "user", content: value },
      { role: "assistant", content: data.answer },
    ].slice(-4);
    requests++;
  } catch {
    loading.textContent =
      "A IA da demonstração está indisponível agora. Tente novamente em instantes.";
  } finally {
    input.disabled = false;
    send.disabled = false;
    sector.disabled = false;
    input.focus();
  }
});
reset();

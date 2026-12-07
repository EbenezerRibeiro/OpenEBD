import { mountPedido } from "../components/pedido-form.js";
import { initStore } from "../components/store.js";

async function main() {
  const store = await initStore();
  await mountPedido({
    store,
    titulo: "Novo Pedido de Revistas",
    subtitulo: "Carrinho multi-revista",
    nav: "novo",
    ativo: ""
  });
}

main();

import { mountPedido } from "../components/pedido-form.js";
import { initStore } from "../components/store.js";

async function main() {
  const store = await initStore();
  await mountPedido({
    store,
    titulo: "Fazer Pedido de Revista",
    subtitulo: "Carrinho rápido",
    nav: "novo",
    ativo: ""
  });
}

main();

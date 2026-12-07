import { mountTrimestre } from "../components/trimestre-form.js";
import { initStore } from "../components/store.js";

async function main() {
  const store = await initStore();
  await mountTrimestre({ store });
}

main();
import type { State } from "./game";

export function createComputerTurn(play: (state: State, edge: string) => void) {
  let worker: Worker | undefined;
  let timer = 0;
  let revision = 0;

  function cancel() {
    revision++;
    clearTimeout(timer);
    worker?.terminate();
    worker = undefined;
  }

  function schedule(state: State) {
    cancel();
    const turn = revision;
    const fallback = async () => {
      if (turn !== revision) return;
      worker?.terminate();
      worker = undefined;
      const { computerMove } = await import("./computer");
      if (turn !== revision) return;
      const edge = computerMove(state);
      if (edge) play(state, edge);
    };
    timer = window.setTimeout(() => {
      try {
        worker = new Worker(new URL("./computer.worker.ts", import.meta.url), { type: "module" });
        worker.onmessage = ({ data }) => {
          if (turn === revision) play(state, data);
        };
        worker.onerror = () => void fallback();
        worker.postMessage(state);
      } catch {
        void fallback();
      }
    }, 390);
  }
  return { schedule, cancel };
}

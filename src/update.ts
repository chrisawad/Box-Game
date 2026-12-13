import { registerSW } from "virtual:pwa-register";
import { icon } from "./ui";

type UpdateUI = {
  app: HTMLElement;
  dialog: HTMLDialogElement;
  modal: (title: string, body: string) => void;
  close: () => void;
  mayOffer: () => boolean;
  leaveGame: () => Promise<void>;
};

export function setupUpdates({ app, dialog, modal, close, leaveGame, mayOffer }: UpdateUI) {
  const updateButton = app.querySelector<HTMLButtonElement>("#update")!;
  const updateKey = "box-game.update-offered";
  let updateShown = false;
  try {
    updateShown = sessionStorage.getItem(updateKey) === import.meta.url;
  } catch {}
  function showUpdate() {
    modal(
      "Game update ready",
      '<p id="update-warning">Updating will exit any active game in this tab and return you to setup. You’ll lose progress in that game.</p><div class="dialog-actions"><button class="primary" data-action="apply-update" aria-describedby="update-warning">' +
        icon("install") + ' Update now</button><button class="plain" data-action="close" aria-describedby="update-warning" autofocus>Cancel</button></div>',
    );
    updateShown = true;
    try {
      sessionStorage.setItem(updateKey, import.meta.url);
    } catch {}
  }
  function offerUpdate() {
    if (!mayOffer() || dialog.open) return;
    if (!updateButton.hidden && !updateShown) showUpdate();
  }
  dialog.addEventListener("close", offerUpdate);
  function updateReady() {
    updateButton.hidden = false;
    offerUpdate();
  }
  const updateSW = registerSW({
    onNeedRefresh: updateReady,
    // If another tab updates, let this player decide when to reload.
    onNeedReload: updateReady,
  });
  updateButton.onclick = showUpdate;
  async function applyUpdate(button: HTMLButtonElement) {
    button.disabled = true;
    button.textContent = "Updating…";
    const finishUpdate = async () => {
      if (!dialog.open || !button.isConnected) return;
      close();
      app.inert = true;
      try {
        await leaveGame();
        history.replaceState({ ...history.state, setupAfterUpdate: true }, "");
        try { sessionStorage.removeItem(updateKey); } catch {}
      } finally {
        location.reload();
      }
    };
    try {
      const registration = await navigator.serviceWorker.getRegistration();
      if (!dialog.open || !button.isConnected) return;
      if (!registration?.waiting) {
        await finishUpdate();
        return;
      }
      navigator.serviceWorker.addEventListener("controllerchange", finishUpdate, { once: true });
      await updateSW();
    } catch {
      navigator.serviceWorker.removeEventListener("controllerchange", finishUpdate);
      if (!dialog.open || !button.isConnected) return;
      button.disabled = false;
      button.textContent = "Try again";
      const warning = dialog.querySelector<HTMLElement>("#update-warning")!;
      warning.setAttribute("role", "alert");
      warning.textContent = "The update couldn’t finish. Try again to exit the game and update, or choose Cancel to keep playing.";
    }
  }
  return applyUpdate;
}

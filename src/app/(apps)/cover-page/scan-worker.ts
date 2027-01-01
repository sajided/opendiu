import { drawPage } from "./draw-page";
import type { ScanSettings } from "./scan";

// Runs in the background, so the page still responds while a photo is being prepared.
self.onmessage = async (event: MessageEvent<{ photo: Blob; settings: ScanSettings }>) => {
  try {
    self.postMessage(await drawPage(event.data.photo, event.data.settings));
  } catch {
    self.postMessage(null);
  }
};

import { findPage } from "./find-page";

// Runs in the background, so the camera picture stays smooth while we look for the page.
self.onmessage = (event: MessageEvent<ImageData>) => self.postMessage(findPage(event.data));

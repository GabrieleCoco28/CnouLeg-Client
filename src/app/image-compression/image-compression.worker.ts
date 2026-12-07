/// <reference lib="webworker" />

import { compressImage, ImageCompressionRequest, ImageCompressionResponse } from './image-compression.core';

/** Una richiesta alla volta (le accoda il servizio): decodifica e codifica fuori dal thread della pagina */
addEventListener('message', async ({ data }: MessageEvent<ImageCompressionRequest>) => {
  let response: ImageCompressionResponse;
  try {
    response = { id: data.id, ok: true, result: await compressImage(data.file, data.options) };
  } catch {
    response = { id: data.id, ok: false };
  }
  postMessage(response);
});

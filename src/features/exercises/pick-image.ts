/** No app nativo o envio de imagem ainda não existe (spec §16.3): só na web (pick-image.web.ts). */
export const canPickImage = false;

export async function pickExerciseImage(): Promise<Blob | null> {
  return null;
}

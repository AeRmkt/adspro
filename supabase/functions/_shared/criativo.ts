// Descobre a mídia de um anúncio a partir do criativo que a Meta devolve.
// O lugar da imagem e do vídeo muda conforme o formato do anúncio.

type Obj = Record<string, unknown>;
const obj = (v: unknown): Obj => (v && typeof v === "object" ? v as Obj : {});
const lista = (v: unknown): Obj[] => (Array.isArray(v) ? v.map(obj) : []);
const texto = (v: unknown): string | null => (typeof v === "string" && v ? v : null);

export interface MidiaDoCriativo {
  tipo: "video" | "imagem" | "carrossel";
  videoId: string | null;
  imageHash: string | null;
  imageUrl: string | null;
  instagramId: string | null;
  pageId: string | null;
}

export function midiaDoCriativo(criativo: unknown): MidiaDoCriativo {
  const c = obj(criativo);
  const spec = obj(c.object_story_spec);
  const link = obj(spec.link_data);
  const video = obj(spec.video_data);
  const feed = obj(c.asset_feed_spec);
  const videoId = texto(c.video_id) ?? texto(video.video_id) ?? texto(lista(feed.videos)[0]?.video_id);
  const carrossel = lista(link.child_attachments).length > 1;
  return {
    tipo: carrossel ? "carrossel" : videoId ? "video" : "imagem",
    videoId,
    imageHash: texto(c.image_hash) ?? texto(link.image_hash) ?? texto(video.image_hash) ?? texto(lista(feed.images)[0]?.hash),
    imageUrl: texto(c.image_url) ?? texto(video.image_url) ?? texto(link.picture) ?? texto(c.thumbnail_url),
    instagramId: texto(c.effective_instagram_media_id),
    pageId: texto(spec.page_id) ?? texto(c.effective_object_story_id)?.split("_")[0] ?? null,
  };
}

/** A Meta devolve a prévia como HTML. Só o endereço sai daqui, e só se for dela. */
export function urlDaPrevia(html: unknown): string | null {
  const src = texto(html)?.match(/src="([^"]+)"/)?.[1]?.replace(/&amp;/g, "&");
  if (!src) return null;
  try {
    const u = new URL(src);
    return u.protocol === "https:" && /(^|\.)facebook\.com$/.test(u.hostname) ? u.toString() : null;
  } catch {
    return null;
  }
}

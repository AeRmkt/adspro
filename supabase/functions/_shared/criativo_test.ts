import { assertEquals } from "jsr:@std/assert@1";
import { midiaDoCriativo, urlDaPrevia } from "./criativo.ts";

Deno.test("vídeo: acha o id nos três lugares possíveis", () => {
  assertEquals(midiaDoCriativo({ video_id: "1" }).videoId, "1");
  assertEquals(midiaDoCriativo({ object_story_spec: { video_data: { video_id: "2" } } }).videoId, "2");
  assertEquals(midiaDoCriativo({ asset_feed_spec: { videos: [{ video_id: "3" }] } }).tipo, "video");
});

Deno.test("imagem: prefere a original à miniatura", () => {
  const m = midiaDoCriativo({ image_url: "https://a/grande", thumbnail_url: "https://a/mini", image_hash: "h" });
  assertEquals([m.tipo, m.imageUrl, m.imageHash], ["imagem", "https://a/grande", "h"]);
});

Deno.test("carrossel e criativo vazio", () => {
  assertEquals(midiaDoCriativo({ object_story_spec: { link_data: { child_attachments: [{}, {}] } } }).tipo, "carrossel");
  assertEquals(midiaDoCriativo(undefined), { tipo: "imagem", videoId: null, imageHash: null, imageUrl: null, instagramId: null, pageId: null });
});

Deno.test("página: sai do criativo ou da publicação", () => {
  assertEquals(midiaDoCriativo({ object_story_spec: { page_id: "9" } }).pageId, "9");
  assertEquals(midiaDoCriativo({ effective_object_story_id: "9_1" }).pageId, "9");
});

Deno.test("prévia: aceita só endereço https da Meta", () => {
  assertEquals(urlDaPrevia('<iframe src="https://business.facebook.com/p?a=1&amp;b=2"></iframe>'), "https://business.facebook.com/p?a=1&b=2");
  assertEquals(urlDaPrevia('<iframe src="https://facebook.com.golpe.io/"></iframe>'), null);
  assertEquals(urlDaPrevia('<iframe src="javascript:alert(1)"></iframe>'), null);
});

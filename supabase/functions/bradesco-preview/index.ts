import { previewHandler } from './handler.mjs';

Deno.serve(previewHandler({
  token: Deno.env.get('BRADESCO_PREVIEW_TOKEN'),
  sender: Deno.env.get('BRADESCO_PREVIEW_SENDER'),
  cardLast4: Deno.env.get('BRADESCO_PREVIEW_CARD_LAST4'),
}));

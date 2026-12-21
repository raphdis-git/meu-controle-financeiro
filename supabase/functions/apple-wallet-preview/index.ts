import { walletPreviewHandler } from './handler.mjs';
Deno.serve(walletPreviewHandler(Deno.env.get('BRADESCO_PREVIEW_TOKEN')));

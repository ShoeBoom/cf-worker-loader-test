/**
 * Welcome to Cloudflare Workers! This is your first worker.
 *
 * - Run `npm run dev` in your terminal to start a development server
 * - Open a browser tab at http://localhost:8787/ to see your worker in action
 * - Run `npm run deploy` to publish your worker
 *
 * Bind resources to your worker in `wrangler.jsonc`. After adding bindings, a type definition for the
 * `Env` object can be regenerated with `npm run cf-typegen`.
 *
 * Learn more at https://developers.cloudflare.com/workers/
 */

import { WorkerEntrypoint } from 'cloudflare:workers';
export class Greeter extends WorkerEntrypoint<{}, {
	name: string;
}> {
	fetch() {
		return new Response(`Hello, ${this.ctx.props.name}!`);
	}
}

export default {
	async fetch(request, env, ctx): Promise<Response> {
		const worker = env.LOADER.get('greeter-outbound:v1', () => {
			return {
				compatibilityDate: '2025-09-27',
				mainModule: 'child.js',
				modules: {
					'child.js': `export default {
  async fetch(request) {
    const response = await fetch("https://example.com");
    return response;
  }
};
`,
				},
				globalOutbound: ctx.exports.Greeter({ props: { name: 'Alice' } }),
			};
		});
		return worker.getEntrypoint().fetch(request);
	},
} satisfies ExportedHandler<Env>;

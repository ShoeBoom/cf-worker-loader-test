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
	async getName() {
		console.log('getName', randomNumber);
		const res = await fetch('https://checkip.amazonaws.com');
		const text = await res.text();
		return text;
	}
}
const randomNumber = Math.random();

export default {
	async fetch(request, env, ctx): Promise<Response> {
		console.log('randomNumber', randomNumber);
		const worker = env.LOADER.get('greeter-outbound:v1', () => {
			return {
				compatibilityDate: '2025-09-27',
				mainModule: 'child.js',
				modules: {
					'child.js': `export default {
  async fetch(request, env) {
    const name = await env.GREETER.receiver.getName();
    return new Response(\`Hello, \${name}!\`);
  }
};
`,
				},
				globalOutbound: null,
				env: {
					GREETER: {
						sender: ctx.exports.Greeter({ props: { name: 'Alice' } }),
						receiver: ctx.exports.Greeter({ props: { name: 'Bob' } }),
					},
				},
			};
		});
		return worker.getEntrypoint().fetch(request);
	},
} satisfies ExportedHandler<Env>;

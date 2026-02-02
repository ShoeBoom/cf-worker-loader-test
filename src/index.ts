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

interface Env {
	LOADER: WorkerLoader;
}

type GreeterProps = {
	name: string;
};

export class Greeter extends WorkerEntrypoint<Env, GreeterProps> {
	fetch() {
		return new Response(`Hello, ${this.ctx.props.name}!`);
	}
}

const CHILD_ID = 'greeter-outbound:v1';
const CHILD_MODULE = `export default {
  async fetch(request) {
    const response = await fetch("https://example.com");
    return response;
  }
};
`;

export default {
	async fetch(request, env, ctx): Promise<Response> {
		const worker = env.LOADER.get(CHILD_ID, () => {
			return {
				compatibilityDate: '2025-09-27',
				mainModule: 'child.js',
				modules: {
					'child.js': CHILD_MODULE,
				},
				globalOutbound: ctx.exports.Greeter({ props: { name: 'Alice' } }),
			};
		});
		return worker.getEntrypoint().fetch(request);
	},
} satisfies ExportedHandler<Env>;

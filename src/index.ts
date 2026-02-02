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

interface Env {
	LOADER: WorkerLoader;
}

const CHILD_ID = 'entrypoint-env:v1';
const ENTRY_MESSAGE = 'Hello from loader entrypoint';
const CHILD_MODULE = `import { WorkerEntrypoint } from "cloudflare:workers";

export class EnvEntrypoint extends WorkerEntrypoint {
	fetch() {
		return new Response(this.env.ENTRY_MESSAGE);
	}
}
`;

export default {
	async fetch(request, env): Promise<Response> {
		const worker = env.LOADER.get(CHILD_ID, () => {
			return {
				compatibilityDate: '2025-09-27',
				mainModule: 'child.js',
				modules: {
					'child.js': CHILD_MODULE,
				},
				env: {
					ENTRY_MESSAGE,
				},
			};
		});
		const entrypoint = worker.getEntrypoint('EnvEntrypoint');
		return entrypoint.fetch(request);
	},
} satisfies ExportedHandler<Env>;

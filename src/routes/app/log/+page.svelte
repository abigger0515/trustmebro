<script lang="ts">
	import { goto } from '$app/navigation';
	import { resolve } from '$app/paths';
	import type { Path } from '$app/types';
	import { localizeHref } from '#lib/paraglide/runtime.js';

	$effect(() => {
		void goto(resolve(localizeHref('/app') as Path));
	});
</script>

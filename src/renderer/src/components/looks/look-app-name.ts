const copyName: unknown = globalThis.window?.api?.updater?.copyName

/** The app's name in the header and on the start screen; only shown, never an ID, path or key. */
// Why the type check: the web client's bridge answers a missing field with a stand-in, not undefined.
export const LOOK_APP_NAME = typeof copyName === 'string' && copyName ? copyName : 'Bloom'
